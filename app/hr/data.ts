import 'server-only'
import { supabase, supabaseConfigured } from '@/lib/supabase'
import { sendMessage } from '@/lib/telegram'
import type { Rec } from '@/lib/records'
import type { FieldDef } from '@/lib/record-fields'
import type { SessionUser } from '@/lib/perms'
import { leaveYearOf,
  DEFAULT_HR_SETTINGS, entitlement, leaveCovers, matchStaff, nowMYT, usedDays, type HrSettings,
} from '@/lib/hr'

// Server-side HR plumbing shared by the HR pages and app/_actions/hr.ts.
// NOT a 'use server' file on purpose: nothing here is callable from the browser.

const withMeta = (rows: any[] | null): Rec[] => (rows ?? []).map(r => ({ ...r, meta: r.meta ?? {} })) as Rec[]

/** Every row of one category, newest first (HR rows are company-wide). */
export async function rowsOf(category: string): Promise<Rec[]> {
  if (!supabaseConfigured) return []
  const { data } = await supabase.from('records').select('*').eq('category', category).order('created_at', { ascending: false })
  return withMeta(data)
}

export async function rowById(id: number, category: string): Promise<Rec | null> {
  if (!Number.isInteger(id) || id <= 0) return null
  const { data } = await supabase.from('records').select('*').eq('id', id).eq('category', category).maybeSingle()
  return data ? ({ ...data, meta: data.meta ?? {} } as Rec) : null
}

// ---------- settings row (category 'setting', title 'hr') ----------
// getRecords() hides category 'setting', so it is read directly here.
export async function getHrSettings(): Promise<HrSettings> {
  if (!supabaseConfigured) return { ...DEFAULT_HR_SETTINGS }
  const { data } = await supabase.from('records').select('meta').eq('category', 'setting').eq('title', 'hr').maybeSingle()
  const meta = (data?.meta ?? {}) as Record<string, unknown>
  const start = typeof meta.start_time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(meta.start_time) ? meta.start_time : DEFAULT_HR_SETTINGS.start_time
  const grace = Number(meta.grace_min)
  return { start_time: start, grace_min: Number.isFinite(grace) && grace >= 0 ? grace : DEFAULT_HR_SETTINGS.grace_min }
}

export async function saveHrSettingsRow(s: HrSettings) {
  const { data } = await supabase.from('records').select('id, meta').eq('category', 'setting').eq('title', 'hr').maybeSingle()
  const meta = { ...((data?.meta ?? {}) as Record<string, unknown>), ...s }
  if (data) return supabase.from('records').update({ meta }).eq('id', data.id)
  return supabase.from('records').insert({ category: 'setting', title: 'hr', status: 'active', amount: 0, meta })
}

// ---------- the signed-in user's own staff record ----------
export async function myStaff(user: SessionUser): Promise<Rec | null> {
  return matchStaff(await rowsOf('staff'), user)
}

// ---------- leave bookkeeping ----------
/**
 * Keep the staff record's meta.leave_left (Annual days left) in step when Annual
 * leave is approved (delta < 0) or an approved one is cancelled/rejected/deleted
 * (delta > 0). It ADJUSTS the stored number, so a starting balance the owner typed
 * in Staff is respected; with no number stored yet it starts from entitlement − used.
 */
export async function adjustLeaveLeft(staffId: number, delta: number, year: string) {
  const staff = await rowById(staffId, 'staff')
  if (!staff || !delta) return
  const stored = staff.meta.leave_left
  const storedYear = leaveYearOf(staff)
  const hasStored = stored !== null && stored !== undefined && stored !== '' && Number.isFinite(Number(stored))
  // Leave in an older year than the stored balance doesn't touch this year's number.
  if (hasStored && year < storedYear) return
  let left: number
  if (hasStored && year === storedYear) {
    left = Number(stored) + delta
  } else {
    // No number yet, or a new year has started: fresh entitlement minus that year's approved leave.
    const leaves = await rowsOf('leave') // already includes this change
    left = (entitlement(staff, 'Annual') ?? 0) - usedDays(leaves, staffId, 'Annual', year)
  }
  left = Math.round(left * 10) / 10
  await supabase.from('records').update({ meta: { ...staff.meta, leave_left: left, leave_year: year } }).eq('id', staffId)
}

/**
 * Keep each staff member's status in step with approved leave TODAY:
 *  • off today and active/probation → 'on leave' (remembering the old status)
 *  • back from leave (status set by this sync) → the remembered status
 * A status set by hand (e.g. 'on leave' typed in the Staff form) is left alone.
 * Cheap and safe to call on every HR page load and after each leave decision.
 */
export async function syncLeaveStatus() {
  if (!supabaseConfigured) return
  const today = nowMYT().date
  const [staff, leaves] = await Promise.all([rowsOf('staff'), rowsOf('leave')])
  const offToday = new Set(leaves.filter(l => leaveCovers(l, today)).map(l => Number(l.meta?.staff_id)))
  const jobs: PromiseLike<unknown>[] = []
  for (const s of staff) {
    const off = offToday.has(s.id)
    if (off && (s.status === 'active' || s.status === 'probation')) {
      jobs.push(supabase.from('records').update({ status: 'on leave', meta: { ...s.meta, leave_auto: true, prev_status: s.status } }).eq('id', s.id))
    } else if (!off && s.status === 'on leave' && s.meta?.leave_auto) {
      const { leave_auto: _a, prev_status, ...rest } = s.meta
      jobs.push(supabase.from('records').update({ status: prev_status === 'probation' ? 'probation' : 'active', meta: rest }).eq('id', s.id))
    }
  }
  await Promise.all(jobs)
}

// ---------- form cleaning (same rules as the generic save) ----------
export type Cleaned = { ok: true; patch: Record<string, unknown>; meta: Record<string, unknown> } | { ok: false; message: string }

/** Check and convert form values against a field list. Unknown keys are ignored. */
export function cleanValues(fields: FieldDef[], values: Record<string, unknown>): Cleaned {
  const patch: Record<string, unknown> = {}
  const meta: Record<string, unknown> = {}
  for (const f of fields) {
    const raw = values?.[f.key]
    let v: unknown = typeof raw === 'string' ? raw.trim() : raw ?? ''
    if (f.required && (v === '' || v === null)) return { ok: false, message: `Please fill in "${f.label}".` }
    if (f.type === 'number') {
      if (v === '' || v === null) v = null
      else {
        const n = Number(v)
        if (!Number.isFinite(n) || n < 0 || n > 1e9) return { ok: false, message: `"${f.label}" must be a number.` }
        v = Math.round(n * 100) / 100
      }
    } else if (f.type === 'date') {
      if (v === '') v = null
      else if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) return { ok: false, message: `"${f.label}" must be a date.` }
    } else if (f.type === 'time') {
      if (v === '') v = null
      else if (typeof v !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) return { ok: false, message: `"${f.label}" must be a time like 09:30.` }
    } else if (f.type === 'select') {
      if (typeof v !== 'string' || (f.options && !f.options.includes(v))) return { ok: false, message: `Pick a "${f.label}".` }
      if (v === '') v = null
    } else {
      v = String(v ?? '').slice(0, f.type === 'textarea' ? 2000 : 200)
      if (v === '') v = null
    }
    if (f.key.startsWith('meta.')) {
      if (v !== null) meta[f.key.slice(5)] = v
    } else {
      patch[f.key] = v
    }
  }
  return { ok: true, patch, meta }
}

// ---------- receipts (the Vault's private 'vault' bucket) ----------
export const RECEIPT_BUCKET = 'vault'
const SIGNED_URL_TTL = 600 // 10 minutes: long enough to look, short enough that a copied link dies

/** A short-lived link to a receipt (null when missing or the bucket can't sign it). */
export async function receiptUrl(path: unknown): Promise<string | null> {
  if (typeof path !== 'string' || !path.startsWith('claims/')) return null
  try {
    const { data, error } = await supabase.storage.from(RECEIPT_BUCKET).createSignedUrl(path, SIGNED_URL_TTL)
    return error ? null : data?.signedUrl ?? null
  } catch {
    return null
  }
}

/** Signed links for many claims at once: claim id → url. */
export async function receiptUrls(rows: Rec[]): Promise<Record<number, string>> {
  const out: Record<number, string> = {}
  await Promise.all(rows.filter(r => r.meta?.receipt_path).map(async r => {
    const u = await receiptUrl(r.meta.receipt_path)
    if (u) out[r.id] = u
  }))
  return out
}

// ---------- Telegram ----------
/** Tell the owner on Telegram. Never throws: a failed ping must not block the request. */
export async function notifyOwner(html: string) {
  const chat = process.env.OWNER_CHAT_ID
  if (!chat) return
  try {
    await sendMessage(chat, html)
  } catch (e) {
    console.warn('[CFO] HR Telegram ping failed:', e)
  }
}
