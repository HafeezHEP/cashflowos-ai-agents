import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Rec } from './records'

// ============================================================
// Websites & Sales Feed — the brain of POST /api/ingest and the /websites page.
//
// The owner's websites (digital store, unit trust site, later the physical store)
// send three kinds of events with their own API key:
//   • sale     → a cash_in row (status 'paid', meta.source 'website') + a Telegram ping
//   • lead     → a lead row (status 'new', meta.source 'Website: <site>')
//   • visitors → one traffic row per website per day (SET, not added)
//
// This file has NO server-only / path-alias imports on purpose: scripts/test-ingest.mjs
// runs handleIngest() straight in Node (no server), passing its own Supabase client.
// The route (app/api/ingest/route.ts) passes the app's client + the Telegram sender.
//
// Keys: the full key is shown ONCE when it is made; only sha256(key) (meta.key_hash)
// and the last 4 characters (meta.key_hint) are stored. Keys are never logged.
// ============================================================

// Two keys per website:
//   • SERVER key (hep_live_…, secret, kept on the website's server): every event.
//     Stored as meta.key_hash + meta.key_hint.
//   • FORM key (hep_form_…, public, fine to put in a web page): enquiries ('lead') ONLY.
//     Stored as meta.form_key_hash + meta.form_key_hint.
export const KEY_PREFIX = 'hep_live_'
export const FORM_KEY_PREFIX = 'hep_form_'
export type KeyKind = 'server' | 'form'
export const LEAD_IP_LIMIT_PER_MIN = 10
export const MAX_BODY_BYTES = 10 * 1024
export const RATE_LIMIT_PER_MIN = 120
export const MAX_SALE_RM = 1_000_000

/** sha256 of a key, as lowercase hex (what meta.key_hash stores). */
export const hashKey = (key: string) => createHash('sha256').update(key, 'utf8').digest('hex')

/**
 * A brand-new key with its hash and 4-char hint.
 * server: `hep_live_` + 32 random bytes as base64url. form: `hep_form_` + 24 random bytes.
 */
export function newSiteKey(kind: KeyKind = 'server'): { key: string; hash: string; hint: string } {
  const key = kind === 'form'
    ? FORM_KEY_PREFIX + randomBytes(24).toString('base64url')
    : KEY_PREFIX + randomBytes(32).toString('base64url')
  return { key, hash: hashKey(key), hint: key.slice(-4) }
}

/** Where each kind of key's hash and hint live in a website's meta. */
export const KEY_FIELDS: Record<KeyKind, { hash: string; hint: string; created: string }> = {
  server: { hash: 'key_hash', hint: 'key_hint', created: 'key_created_at' },
  form: { hash: 'form_key_hash', hint: 'form_key_hint', created: 'form_key_created_at' },
}

/** Today in Malaysia (YYYY-MM-DD). Same as todayMYT() in lib/brief.ts (kept local: no imports). */
export const todayMYT = () => new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10)

/** The Malaysian calendar day of an ISO time. */
const dayMYT = (ms: number) => new Date(ms + 8 * 3_600_000).toISOString().slice(0, 10)

/** Add (or subtract) days to a YYYY-MM-DD date. */
export const addDays = (day: string, n: number) => new Date(Date.parse(day + 'T00:00:00Z') + n * 86_400_000).toISOString().slice(0, 10)

/** Telegram HTML escape + cut, same rules as esc() in lib/brief.ts. */
export const escTg = (s: unknown, max = 80) => {
  const t = String(s ?? '')
  const cut = t.length > max ? t.slice(0, max - 1) + '…' : t
  return cut.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/** RM formatting, same as rm() in lib/records.ts. */
export const rmText = (n: number) => {
  const v = Number(n || 0)
  const sen = Math.round(v * 100) % 100 !== 0
  return 'RM ' + v.toLocaleString('en-MY', { minimumFractionDigits: sen ? 2 : 0, maximumFractionDigits: 2 })
}

// ------------------------------------------------------------
// Light rate limit: 120 requests a minute per key (counted by the key's hash, so
// the key itself is never kept). In memory, per server instance — a speed bump,
// not a wall.
// ------------------------------------------------------------
const hits = new Map<string, { start: number; count: number }>()
function rateLimited(bucket: string, limit: number, now = Date.now()): boolean {
  if (hits.size > 5000) for (const [k, v] of hits) if (now - v.start > 60_000) hits.delete(k)
  const h = hits.get(bucket)
  if (!h || now - h.start > 60_000) {
    hits.set(bucket, { start: now, count: 1 })
    return false
  }
  h.count++
  return h.count > limit
}
/** For tests only: forget the rate-limit counters. */
export const resetRateLimit = () => hits.clear()

// ------------------------------------------------------------
// Validation helpers. Each returns the clean value or throws Bad(message).
// ------------------------------------------------------------
class Bad extends Error {}

const EMAIL_RE = /^[^\s@<>()[\],;:"]+@[^\s@<>()[\],;:"]+\.[a-z]{2,}$/i
const PHONE_RE = /^[0-9+()\-.\s]{6,30}$/
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/

function str(v: unknown, field: string, max: number, required: boolean): string | null {
  if (v === undefined || v === null || v === '') {
    if (required) throw new Bad(`"${field}" is required.`)
    return null
  }
  if (typeof v !== 'string' && typeof v !== 'number') throw new Bad(`"${field}" must be text.`)
  // Drop control characters (keep normal line breaks in messages).
  const s = String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim()
  if (!s) {
    if (required) throw new Bad(`"${field}" is required.`)
    return null
  }
  if (s.length > max) throw new Bad(`"${field}" is too long (max ${max} characters).`)
  return s
}

function email(v: unknown): string | null {
  const s = str(v, 'email', 254, false)
  if (s && !EMAIL_RE.test(s)) throw new Bad('"email" is not a valid email address.')
  return s ? s.toLowerCase() : null
}

function validDay(s: string): boolean {
  if (!DAY_RE.test(s)) return false
  const t = Date.parse(s + 'T00:00:00Z')
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === s
}

/** A sale's paid day (MYT): from paid_at (YYYY-MM-DD or a full ISO time), else today. */
function paidDay(v: unknown): string {
  if (v === undefined || v === null || v === '') return todayMYT()
  if (typeof v !== 'string' || v.length > 40) throw new Bad('"paid_at" must be a date like 2026-12-13 or an ISO time.')
  let day: string
  if (DAY_RE.test(v)) {
    if (!validDay(v)) throw new Bad('"paid_at" is not a real date.')
    day = v
  } else {
    const t = Date.parse(v)
    if (!Number.isFinite(t)) throw new Bad('"paid_at" must be a date like 2026-12-13 or an ISO time.')
    day = dayMYT(t)
  }
  if (day > addDays(todayMYT(), 1)) throw new Bad('"paid_at" is in the future.')
  if (day < '2000-01-01') throw new Bad('"paid_at" is too far in the past.')
  return day
}

// ------------------------------------------------------------
// The website a key belongs to.
// ------------------------------------------------------------
export type Site = { id: number; title: string; status: string; meta: Record<string, any> }

/** A stored hash as 32 bytes; a missing/odd one becomes zeros (never matches) so timing stays flat. */
const hashBuf = (v: unknown) => {
  const h = String(v ?? '')
  return /^[0-9a-f]{64}$/.test(h) ? { buf: Buffer.from(h, 'hex'), real: true } : { buf: Buffer.alloc(32), real: false }
}

/**
 * Find the website one of whose two key hashes (server or form) matches, comparing
 * EVERY hash of EVERY site in constant time, and say which kind of key it was.
 */
async function findSite(db: SupabaseClient, keyHash: string): Promise<{ site: Site; kind: KeyKind } | null> {
  const { data, error } = await db.from('records').select('id, title, status, meta').eq('category', 'website')
  if (error) throw new Error('could not read websites')
  const want = Buffer.from(keyHash, 'hex')
  let found: { site: Site; kind: KeyKind } | null = null
  for (const row of (data ?? []) as Site[]) {
    for (const kind of ['server', 'form'] as const) {
      const h = hashBuf(row.meta?.[KEY_FIELDS[kind].hash])
      const match = timingSafeEqual(h.buf, want) && h.real
      if (match && !found) found = { site: { ...row, meta: row.meta ?? {} }, kind }
    }
  }
  return found
}

// ------------------------------------------------------------
// handleIngest — the whole API in one function.
// ------------------------------------------------------------
export type IngestResult = { status: number; body: { ok: boolean; id?: number; duplicate?: boolean; error?: string } }
export type IngestDeps = {
  db: SupabaseClient
  /** Sends a Telegram HTML message to the owner. Errors are swallowed. */
  notify?: (html: string) => Promise<unknown>
}
export type IngestOpts = {
  /** True when the request came from a web browser (it carried an Origin header). */
  fromBrowser?: boolean
  /** The caller's IP (first x-forwarded-for entry), for the per-IP enquiry limit. */
  ip?: string | null
}

const fail = (status: number, error: string): IngestResult => ({ status, body: { ok: false, error } })

/** Parse the raw request text: max 10 KB, must be a JSON object. */
export function parseIngestBody(text: string): { ok: true; body: Record<string, unknown> } | { ok: false; result: IngestResult } {
  if (Buffer.byteLength(text, 'utf8') > MAX_BODY_BYTES) return { ok: false, result: fail(413, 'Body is too large (max 10 KB).') }
  try {
    const body = JSON.parse(text)
    if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, result: fail(400, 'Body must be a JSON object.') }
    return { ok: true, body }
  } catch {
    return { ok: false, result: fail(400, 'Body is not valid JSON.') }
  }
}

/** Pull the key out of an `Authorization: Bearer <key>` header. */
export function bearerKey(header: string | null | undefined): string | null {
  const m = /^Bearer\s+(\S+)\s*$/i.exec(header ?? '')
  return m ? m[1] : null
}

export async function handleIngest(
  key: string | null,
  body: unknown,
  deps: IngestDeps,
  opts: IngestOpts = {},
): Promise<IngestResult> {
  // 1. Who is calling? (Never log or echo the key.)
  const prefixOk = !!key && (key.startsWith(KEY_PREFIX) || key.startsWith(FORM_KEY_PREFIX))
  if (!key || !prefixOk || key.length < 20 || key.length > 200) return fail(401, 'Missing or invalid API key.')
  const keyHash = hashKey(key)
  if (rateLimited('key:' + keyHash, RATE_LIMIT_PER_MIN)) return fail(429, 'Too many requests. Slow down (max 120 a minute).')
  let found: { site: Site; kind: KeyKind } | null
  try {
    found = await findSite(deps.db, keyHash)
  } catch {
    return fail(500, 'Server error. Try again shortly.')
  }
  if (!found) return fail(401, 'Missing or invalid API key.')
  const { site, kind } = found
  if ((site.status || '').toLowerCase() === 'paused') return fail(403, 'This website is paused in the dashboard.')

  // 2. What happened?
  if (!body || typeof body !== 'object' || Array.isArray(body)) return fail(400, 'Body must be a JSON object.')
  const b = body as Record<string, unknown>
  const event = b.event
  // The public form key may only send enquiries. This is the real control; the
  // Origin check below is just a second guard against coding mistakes.
  if (kind === 'form' && event !== 'lead') return fail(403, 'This key can only send enquiries (event "lead"). Use the server key for sales and visitors.')
  // Enquiries can come from browsers: a light per-IP limit on top of the per-key one.
  if (event === 'lead' && opts.ip && rateLimited('ip:' + opts.ip, LEAD_IP_LIMIT_PER_MIN)) {
    return fail(429, 'Too many enquiries from this connection. Please try again in a minute.')
  }
  try {
    let res: IngestResult
    if (event === 'sale') {
      // Sales carry money: they must come from the website's server, never a browser.
      if (opts.fromBrowser) return fail(403, 'Send sales from your website\'s server, not from the browser.')
      res = await ingestSale(deps, site, b)
    } else if (event === 'lead') res = await ingestLead(deps, site, b)
    else if (event === 'visitors') res = await ingestVisitors(deps, site, b)
    else return fail(400, '"event" must be "sale", "lead" or "visitors".')
    if (res.body.ok) await touchSite(deps.db, site.id).catch(() => undefined)
    return res
  } catch (e) {
    if (e instanceof Bad) return fail(400, e.message)
    console.error('[CFO] ingest failed:', e instanceof Error ? e.message : 'unknown error')
    return fail(500, 'Server error. Try again shortly.')
  }
}

/**
 * Stamp meta.last_event_at. The write only lands if both key hashes are still the
 * ones just read, so a key replaced in the meantime is never put back. A write that
 * misses (key changed) is simply skipped: the stamp is nice-to-have.
 */
async function touchSite(db: SupabaseClient, id: number) {
  const { data } = await db.from('records').select('meta').eq('id', id).eq('category', 'website').maybeSingle()
  if (!data) return
  const meta = (data.meta ?? {}) as Record<string, unknown>
  let q = db.from('records').update({ meta: { ...meta, last_event_at: new Date().toISOString() } }).eq('id', id).eq('category', 'website')
  for (const kind of ['server', 'form'] as const) {
    const field = KEY_FIELDS[kind].hash
    const v = meta[field]
    q = typeof v === 'string' && v ? q.eq(`meta->>${field}`, v) : q.is(`meta->>${field}`, null)
  }
  await q
}

async function ingestSale(deps: IngestDeps, site: Site, b: Record<string, unknown>): Promise<IngestResult> {
  const order_id = str(b.order_id, 'order_id', 100, true)!
  const product = str(b.product, 'product', 200, true)!
  const customer = str(b.customer_name, 'customer_name', 120, false)
  const mail = email(b.email)
  const currency = str(b.currency, 'currency', 10, false)
  if (currency && currency.toUpperCase() !== 'MYR') throw new Bad('Only "MYR" (Ringgit) is accepted for "currency".')
  if (typeof b.amount !== 'number' || !Number.isFinite(b.amount)) throw new Bad('"amount" must be a number (RM).')
  if (b.amount < 0 || b.amount > MAX_SALE_RM) throw new Bad('"amount" must be between 0 and 1,000,000.')
  const amount = Math.round(b.amount * 100) / 100
  const day = paidDay(b.paid_at)

  // Idempotent: the same order from the same website is only ever saved once.
  const existing = await findSale(deps.db, site.id, order_id)
  if (existing) return { status: 200, body: { ok: true, id: existing, duplicate: true } }

  const meta: Record<string, unknown> = {
    customer: customer ?? undefined,
    email: mail ?? undefined,
    business: site.meta?.business || undefined,
    website_id: site.id,
    order_id,
    product,
    source: 'website',
  }
  if (site.meta?.sample === true) meta.sample = true
  const { data, error } = await deps.db
    .from('records')
    .insert({ category: 'cash_in', title: `${site.title}: ${product}`.slice(0, 300), amount, status: 'paid', due_date: day, meta: JSON.parse(JSON.stringify(meta)) })
    .select('id')
    .single()
  if (error) {
    // If the optional unique index exists, a race lands here: treat it as the duplicate it is.
    if ((error as { code?: string }).code === '23505') {
      const again = await findSale(deps.db, site.id, order_id)
      if (again) return { status: 200, body: { ok: true, id: again, duplicate: true } }
    }
    throw new Error('insert sale failed')
  }

  if (deps.notify) {
    const who = customer || mail
    const text = `💰 New sale — ${escTg(site.title, 60)}: ${escTg(product, 80)} ${rmText(amount)}${who ? ` (${escTg(who, 60)})` : ''}`
    await deps.notify(text).catch(() => undefined)
  }
  return { status: 200, body: { ok: true, id: data.id } }
}

async function findSale(db: SupabaseClient, websiteId: number, orderId: string): Promise<number | null> {
  const { data, error } = await db
    .from('records')
    .select('id')
    .eq('category', 'cash_in')
    .eq('meta->>website_id', String(websiteId))
    .eq('meta->>order_id', orderId)
    .limit(1)
  if (error) throw new Error('could not check for a duplicate sale')
  return data?.[0]?.id ?? null
}

async function ingestLead(deps: IngestDeps, site: Site, b: Record<string, unknown>): Promise<IngestResult> {
  const name = str(b.name, 'name', 120, true)!
  const mail = email(b.email)
  const phone = str(b.phone, 'phone', 30, false)
  if (phone && !PHONE_RE.test(phone)) throw new Bad('"phone" may only have digits, spaces, + - ( ) and dots.')
  const message = str(b.message, 'message', 2000, false)
  const interest = str(b.interest, 'interest', 200, false)

  const meta: Record<string, unknown> = {
    source: `Website: ${site.title}`.slice(0, 200),
    email: mail ?? undefined,
    phone: phone ?? undefined,
    interest: interest ?? undefined,
    business: site.meta?.business || undefined,
    website_id: site.id,
  }
  if (site.meta?.sample === true) meta.sample = true
  const { data, error } = await deps.db
    .from('records')
    .insert({ category: 'lead', title: name, status: 'new', amount: 0, notes: message, meta: JSON.parse(JSON.stringify(meta)) })
    .select('id')
    .single()
  if (error) throw new Error('insert lead failed')

  if (deps.notify) {
    await deps.notify(`📝 New enquiry — ${escTg(site.title, 60)}: ${escTg(name, 60)}${interest ? ` (${escTg(interest, 60)})` : ''}`).catch(() => undefined)
  }
  return { status: 200, body: { ok: true, id: data.id } }
}

async function ingestVisitors(deps: IngestDeps, site: Site, b: Record<string, unknown>): Promise<IngestResult> {
  const date = typeof b.date === 'string' ? b.date : ''
  if (!validDay(date)) throw new Bad('"date" must be a real date like 2026-12-13.')
  const today = todayMYT()
  if (date > addDays(today, 1)) throw new Bad('"date" is in the future.')
  if (date < addDays(today, -400)) throw new Bad('"date" is more than 400 days ago.')
  const count = b.count
  if (typeof count !== 'number' || !Number.isInteger(count) || count < 0 || count > 10_000_000) {
    throw new Bad('"count" must be a whole number from 0 to 10,000,000.')
  }

  // One row per website per day: SET the number (sending again replaces it).
  const { data: rows, error } = await deps.db
    .from('records')
    .select('id, meta')
    .eq('category', 'traffic')
    .eq('meta->>website_id', String(site.id))
    .eq('due_date', date)
    .order('id', { ascending: true })
  if (error) throw new Error('could not read traffic')
  if (rows && rows.length) {
    const row = rows[0]
    const { error: upErr } = await deps.db
      .from('records')
      .update({ meta: { ...(row.meta ?? {}), visitors: count, business: site.meta?.business || row.meta?.business } })
      .eq('id', row.id)
    if (upErr) throw new Error('update traffic failed')
    return { status: 200, body: { ok: true, id: row.id } }
  }
  const meta: Record<string, unknown> = { website_id: site.id, visitors: count, business: site.meta?.business || undefined }
  if (site.meta?.sample === true) meta.sample = true
  const { data, error: insErr } = await deps.db
    .from('records')
    .insert({ category: 'traffic', title: `Visitors — ${site.title} ${date}`.slice(0, 300), status: 'recorded', amount: 0, due_date: date, meta: JSON.parse(JSON.stringify(meta)) })
    .select('id')
    .single()
  if (insErr) throw new Error('insert traffic failed')
  return { status: 200, body: { ok: true, id: data.id } }
}

// ============================================================
// Page helpers (the /websites tab). Pure functions over records.
// ============================================================
export type SiteStats = { sales: number; salesRM: number; leads: number; visitors: number; conversion: number }
export type DayPoint = { day: string; visitors: number; salesRM: number }

const belongs = (r: Rec, siteId: number) => Number(r.meta?.website_id) === siteId

/** Sales, sales RM, leads, visitors and conversion (sales ÷ visitors, %) for one site over the last `days` days. */
export function siteStats(rows: Rec[], siteId: number, days: number, today = todayMYT()): SiteStats {
  const from = addDays(today, -(days - 1))
  const inRange = (d: string | null | undefined) => !!d && d >= from && d <= today
  const sales = rows.filter(r => r.category === 'cash_in' && belongs(r, siteId) && inRange(r.due_date))
  const leads = rows.filter(r => r.category === 'lead' && belongs(r, siteId) && inRange(dayMYT(Date.parse(r.created_at))))
  const visitors = rows
    .filter(r => r.category === 'traffic' && belongs(r, siteId) && inRange(r.due_date))
    .reduce((s, r) => s + Number(r.meta?.visitors || 0), 0)
  const salesRM = sales.reduce((s, r) => s + Number(r.amount || 0), 0)
  return {
    sales: sales.length,
    salesRM: Math.round(salesRM * 100) / 100,
    leads: leads.length,
    visitors,
    conversion: visitors > 0 ? Math.round((sales.length / visitors) * 1000) / 10 : 0,
  }
}

/** Visitors and sales RM for each of the last `days` days (oldest first). */
export function dailySeries(rows: Rec[], siteId: number, days = 30, today = todayMYT()): DayPoint[] {
  const out: DayPoint[] = []
  const idx = new Map<string, DayPoint>()
  for (let i = days - 1; i >= 0; i--) {
    const p = { day: addDays(today, -i), visitors: 0, salesRM: 0 }
    out.push(p)
    idx.set(p.day, p)
  }
  for (const r of rows) {
    if (!belongs(r, siteId) || !r.due_date) continue
    const p = idx.get(r.due_date)
    if (!p) continue
    if (r.category === 'traffic') p.visitors += Number(r.meta?.visitors || 0)
    else if (r.category === 'cash_in') p.salesRM += Number(r.amount || 0)
  }
  return out
}

/** The latest sales and leads from one site (newest first). */
export function latestEvents(rows: Rec[], siteId: number, n = 10): Rec[] {
  return rows
    .filter(r => (r.category === 'cash_in' || r.category === 'lead') && belongs(r, siteId))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, n)
}

/** "5 min ago", "3 h ago", "2 days ago" or "Never". */
export function ago(iso: unknown, now = Date.now()): string {
  const t = typeof iso === 'string' ? Date.parse(iso) : NaN
  if (!Number.isFinite(t)) return 'Never'
  const s = Math.max(0, Math.round((now - t) / 1000))
  if (s < 60) return 'Just now'
  if (s < 3600) return `${Math.round(s / 60)} min ago`
  if (s < 86_400) return `${Math.round(s / 3600)} h ago`
  const d = Math.round(s / 86_400)
  return d === 1 ? 'Yesterday' : `${d} days ago`
}
