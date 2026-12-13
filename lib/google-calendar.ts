import 'server-only'
import crypto from 'crypto'
import { supabase, supabaseConfigured } from './supabase'
import { addDays, endTime, isISODate, isTime, TZ } from './calendar'

// Google Calendar sync — plain fetch, no Google library.
//
// Setup (owner, once): add GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET (and optionally
// GOOGLE_CALENDAR_ID, default 'primary') in Vercel, then press "Connect Google
// Calendar" on the Calendar tab. Google gives us a long-lived refresh token, which is
// kept in the private `app_secrets` table (name 'google_refresh_token'), never in the
// browser. Every sync call swaps it for a short-lived access token.
//
// Sync NEVER blocks a save: every function here catches its own errors and returns a
// result the caller can show as a small "not synced" note.

const TOKEN_NAME = 'google_refresh_token'
export const GOOGLE_SCOPE = 'https://www.googleapis.com/auth/calendar.events'
export const STATE_COOKIE = 'hep_gstate'
const API = 'https://www.googleapis.com/calendar/v3'

export function googleEnv() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() || ''
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || ''
  const calendarId = process.env.GOOGLE_CALENDAR_ID?.trim() || 'primary'
  return { clientId, clientSecret, calendarId, ready: !!clientId && !!clientSecret }
}

/** The callback address Google must have on file for this site. */
export const redirectUri = (origin: string) => `${origin.replace(/\/+$/, '')}/api/google/callback`

/** This site's public address, from the request headers (works behind Vercel's proxy). */
export function originFrom(h: Headers, fallbackUrl?: string): string {
  const host = h.get('x-forwarded-host') || h.get('host')
  if (host) {
    const proto = h.get('x-forwarded-proto') || (host.startsWith('localhost') || host.startsWith('127.') ? 'http' : 'https')
    return `${proto.split(',')[0].trim()}://${host.split(',')[0].trim()}`
  }
  return fallbackUrl ? new URL(fallbackUrl).origin : ''
}

// ---------- OAuth state (CSRF) ----------
const sign = (v: string) => crypto.createHmac('sha256', googleEnv().clientSecret || 'hep').update(v).digest('base64url')

/** A fresh random state and the signed cookie value that proves it came from us. */
export function newState(): { state: string; cookie: string } {
  const state = crypto.randomBytes(24).toString('base64url')
  return { state, cookie: `${state}.${sign(state)}` }
}

export function checkState(state: string | null, cookie: string | undefined): boolean {
  if (!state || !cookie) return false
  const [s, sig] = cookie.split('.')
  if (!s || !sig) return false
  const a = crypto.createHash('sha256').update(`${s}.${sig}`).digest()
  const b = crypto.createHash('sha256').update(`${state}.${sign(state)}`).digest()
  return crypto.timingSafeEqual(a, b)
}

export function authUrl(origin: string, state: string): string {
  const p = new URLSearchParams({
    client_id: googleEnv().clientId,
    redirect_uri: redirectUri(origin),
    response_type: 'code',
    scope: GOOGLE_SCOPE,
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state,
  })
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`
}

// ---------- tokens ----------
async function getRefreshToken(): Promise<string | null> {
  if (!supabaseConfigured) return null
  const { data } = await supabase.from('app_secrets').select('value').eq('name', TOKEN_NAME).maybeSingle<{ value: string }>()
  return data?.value || null
}

/** Is Google set up AND connected? */
export async function googleStatus(): Promise<{ ready: boolean; connected: boolean; calendarId: string }> {
  const env = googleEnv()
  if (!env.ready) return { ready: false, connected: false, calendarId: env.calendarId }
  return { ready: true, connected: !!(await getRefreshToken()), calendarId: env.calendarId }
}

/** Swap the code from Google's consent screen for tokens, and keep the refresh token. */
export async function exchangeCode(code: string, origin: string): Promise<{ ok: boolean; message: string }> {
  const env = googleEnv()
  try {
    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code, client_id: env.clientId, client_secret: env.clientSecret,
        redirect_uri: redirectUri(origin), grant_type: 'authorization_code',
      }),
    })
    const body = await res.json().catch(() => ({}))
    if (!res.ok) return { ok: false, message: String(body.error_description || body.error || res.status) }
    if (!body.refresh_token) return { ok: false, message: 'Google did not send a refresh token. Remove the app at myaccount.google.com/permissions and connect again.' }
    const { error } = await supabase.from('app_secrets').upsert({ name: TOKEN_NAME, value: body.refresh_token }, { onConflict: 'name' })
    if (error) return { ok: false, message: 'Could not save the Google connection.' }
    cachedAccess = body.access_token ? { token: body.access_token, exp: Date.now() + (Number(body.expires_in) || 3000) * 1000 - 60_000 } : null
    return { ok: true, message: 'Connected.' }
  } catch (e) {
    console.error('[CAL] Google code exchange failed:', e)
    return { ok: false, message: 'Could not reach Google.' }
  }
}

/** Forget the connection (and ask Google to revoke it, best effort). */
export async function disconnectGoogle(): Promise<void> {
  const token = await getRefreshToken()
  if (token) {
    await fetch('https://oauth2.googleapis.com/revoke', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token }),
    }).catch(() => {})
  }
  await supabase.from('app_secrets').delete().eq('name', TOKEN_NAME)
  cachedAccess = null
  busyCache.clear()
}

let cachedAccess: { token: string; exp: number } | null = null

async function accessToken(): Promise<string | null> {
  if (cachedAccess && cachedAccess.exp > Date.now()) return cachedAccess.token
  const env = googleEnv()
  if (!env.ready) return null
  const refresh = await getRefreshToken()
  if (!refresh) return null
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env.clientId, client_secret: env.clientSecret, refresh_token: refresh, grant_type: 'refresh_token' }),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok || !body.access_token) throw new Error(`token refresh failed: ${body.error || res.status}`)
  cachedAccess = { token: body.access_token, exp: Date.now() + (Number(body.expires_in) || 3000) * 1000 - 60_000 }
  return cachedAccess.token
}

async function gfetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = await accessToken()
  if (!token) throw new Error('not connected')
  return fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(6000),
  })
}

const calPath = () => `/calendars/${encodeURIComponent(googleEnv().calendarId)}/events`

// ---------- push appointments ----------
export type ApptForSync = { id: number; title: string; status: string; due_date: string | null; notes: string | null; meta: Record<string, any> }
export type SyncResult = { synced: boolean; skipped?: boolean; gcalId?: string | null; error?: string }

function eventBody(a: ApptForSync) {
  const m = a.meta ?? {}
  const desc = [
    m.customer ? `Customer: ${m.customer}` : '',
    m.customer_phone ? `Phone: ${m.customer_phone}` : '',
    m.customer_email ? `Email: ${m.customer_email}` : '',
    m.owner ? `Run by: ${m.owner}` : '',
    a.notes ? `\n${a.notes}` : '',
    '\n(Booked in the High End Point dashboard)',
  ].filter(Boolean).join('\n')
  const date = a.due_date as string
  const timed = isTime(m.time)
  return {
    summary: a.title,
    location: m.location || undefined,
    description: desc,
    start: timed ? { dateTime: `${date}T${m.time}:00`, timeZone: TZ } : { date },
    end: timed ? { dateTime: `${date}T${endTime(m.time, Number(m.duration_min) || 60)}:00`, timeZone: TZ } : { date: addDays(date, 1) },
    extendedProperties: { private: { hep_id: String(a.id) } },
  }
}

/**
 * Make Google match this appointment: insert, update, or (when cancelled/deleted) remove.
 * Returns the Google event id to store in meta.gcal_id. Never throws.
 */
export async function syncAppointment(a: ApptForSync, opts: { deleted?: boolean } = {}): Promise<SyncResult> {
  try {
    const { connected } = await googleStatus()
    if (!connected) return { synced: false, skipped: true, gcalId: a.meta?.gcal_id ?? null }
    const existing: string | null = a.meta?.gcal_id || null
    const remove = opts.deleted || (a.status || '').toLowerCase() === 'cancelled' || !isISODate(a.due_date)

    if (remove) {
      if (!existing) return { synced: true, gcalId: null }
      const res = await gfetch(`${calPath()}/${encodeURIComponent(existing)}`, { method: 'DELETE' })
      if (res.ok || res.status === 404 || res.status === 410) return { synced: true, gcalId: null }
      return { synced: false, gcalId: existing, error: `Google said ${res.status}` }
    }

    const body = JSON.stringify(eventBody(a))
    if (existing) {
      const res = await gfetch(`${calPath()}/${encodeURIComponent(existing)}`, { method: 'PATCH', body })
      if (res.ok) return { synced: true, gcalId: existing }
      // Deleted in Google meanwhile → create it again below.
      if (res.status !== 404 && res.status !== 410) return { synced: false, gcalId: existing, error: `Google said ${res.status}` }
    }
    const res = await gfetch(calPath(), { method: 'POST', body })
    const json = await res.json().catch(() => ({}))
    if (!res.ok || !json.id) return { synced: false, gcalId: existing, error: `Google said ${res.status}` }
    return { synced: true, gcalId: json.id }
  } catch (e) {
    console.error('[CAL] Google sync failed for appointment', a.id, e)
    return { synced: false, gcalId: a.meta?.gcal_id ?? null, error: e instanceof Error ? e.message : 'sync failed' }
  }
}

// ---------- read the owner's other events (busy blocks) ----------
export type BusyBlock = { id: string; date: string; time?: string; end?: string; title: string }
const busyCache = new Map<string, { at: number; data: BusyBlock[] }>()
const BUSY_TTL = 60_000

const mytParts = (iso: string) => {
  const d = new Date(Date.parse(iso) + 8 * 3_600_000).toISOString()
  return { date: d.slice(0, 10), time: d.slice(11, 16) }
}

/**
 * The owner's own Google events between two MYT dates (read-only), minus the ones this
 * app created. Cached ~60 seconds. Returns [] when not connected or on any error.
 */
export async function listBusy(from: string, to: string): Promise<BusyBlock[]> {
  const key = `${from}|${to}`
  const hit = busyCache.get(key)
  if (hit && Date.now() - hit.at < BUSY_TTL) return hit.data
  try {
    const { connected } = await googleStatus()
    if (!connected) return []
    const p = new URLSearchParams({
      timeMin: `${from}T00:00:00+08:00`,
      timeMax: `${addDays(to, 1)}T00:00:00+08:00`,
      singleEvents: 'true',
      orderBy: 'startTime',
      maxResults: '250',
      timeZone: TZ,
      fields: 'items(id,status,start,end,extendedProperties)',
    })
    const res = await gfetch(`${calPath()}?${p}`)
    if (!res.ok) throw new Error(`Google said ${res.status}`)
    const json = await res.json()
    const out: BusyBlock[] = []
    for (const ev of (json.items ?? []) as any[]) {
      if (ev.status === 'cancelled' || ev.extendedProperties?.private?.hep_id) continue
      if (ev.start?.date) {
        // All-day (end date is exclusive); one block per day in range.
        const last = addDays(ev.end?.date || ev.start.date, -1)
        for (let d = ev.start.date < from ? from : ev.start.date, i = 0; d <= last && d <= to && i < 62; d = addDays(d, 1), i++) {
          out.push({ id: `${ev.id}-${d}`, date: d, title: 'Busy (Google)' })
        }
      } else if (ev.start?.dateTime) {
        const s = mytParts(ev.start.dateTime)
        const e = ev.end?.dateTime ? mytParts(ev.end.dateTime) : s
        out.push({ id: ev.id, date: s.date, time: s.time, end: e.date === s.date ? e.time : '23:59', title: 'Busy (Google)' })
      }
    }
    busyCache.set(key, { at: Date.now(), data: out })
    if (busyCache.size > 50) busyCache.delete(busyCache.keys().next().value as string)
    return out
  } catch (e) {
    console.error('[CAL] Google busy read failed:', e)
    busyCache.set(key, { at: Date.now(), data: [] })
    return []
  }
}
