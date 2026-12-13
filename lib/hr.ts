// HR helpers shared by the HR pages, the HR server actions and the browser forms.
// Plain TypeScript (no secrets, no database) so client components may import it.
// All dates are Malaysia time (MYT, UTC+8) and stored as 'YYYY-MM-DD'; clock
// times are 'HH:MM' MYT.

import type { FieldDef } from './record-fields'

// ---------- lists ----------
export const LEAVE_TYPES = ['Annual', 'Medical', 'Emergency', 'Unpaid', 'Maternity', 'Paternity', 'Replacement'] as const
export const LEAVE_STATUSES = ['pending', 'approved', 'rejected', 'cancelled'] as const
export const CLAIM_TYPES = ['Travel', 'Mileage', 'Meals', 'Parking/Toll', 'Phone', 'Medical', 'Supplies', 'Other'] as const
export const CLAIM_STATUSES = ['pending', 'approved', 'paid', 'rejected'] as const
export const ATTENDANCE_STATUSES = ['in', 'done', 'absent'] as const
export const JOB_STATUSES = ['open', 'paused', 'closed'] as const
export const CANDIDATE_STAGES = ['applied', 'screening', 'interview', 'offer', 'hired', 'rejected'] as const

/** The onboarding checklist every new hire starts with (key → label). */
export const ONBOARDING_ITEMS: { key: string; label: string }[] = [
  { key: 'offer', label: 'Offer letter signed' },
  { key: 'ic_bank', label: 'IC & bank details' },
  { key: 'statutory', label: 'EPF/SOCSO/EIS registration' },
  { key: 'laptop', label: 'Laptop & accounts' },
  { key: 'login', label: 'App login created' },
  { key: 'plan', label: 'First-week plan' },
]

/** Yearly entitlement when the staff record doesn't say. */
export const DEFAULT_ANNUAL = 14
export const DEFAULT_MEDICAL = 14

/** Work start time + grace period, kept in the settings row (category 'setting', title 'hr'). */
export type HrSettings = { start_time: string; grace_min: number }
export const DEFAULT_HR_SETTINGS: HrSettings = { start_time: '09:00', grace_min: 10 }

/** Receipt uploads: images and PDFs up to 5 MB. */
export const RECEIPT_MAX_BYTES = 5 * 1024 * 1024
export const RECEIPT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf']

// ---------- form fields for the HR forms (shown in the browser, re-checked on the server) ----------
const opts = (xs: readonly string[]) => [...xs]

/** Apply for leave (My HR, and the manager's "Add leave" with a staff picker in front). */
export const LEAVE_FIELDS: FieldDef[] = [
  { key: 'meta.type', label: 'Type of leave', type: 'select', options: opts(LEAVE_TYPES), required: true },
  { key: 'due_date', label: 'First day', type: 'date', required: true },
  { key: 'meta.end_date', label: 'Last day (blank = one day)', type: 'date' },
  { key: 'meta.half_day', label: 'Half day?', type: 'select', options: ['', 'yes'], optionLabels: { '': 'No — full day(s)', yes: 'Yes — half a day' } },
  { key: 'notes', label: 'Reason', type: 'textarea' },
]

/** Submit a claim (My HR). The receipt photo is added by the form itself. */
export const CLAIM_FIELDS: FieldDef[] = [
  { key: 'title', label: 'What was it for?', type: 'text', required: true },
  { key: 'meta.claim_type', label: 'Type', type: 'select', options: opts(CLAIM_TYPES), required: true },
  { key: 'amount', label: 'Amount (RM)', type: 'number', required: true },
  { key: 'due_date', label: 'Receipt date', type: 'date', required: true },
  { key: 'meta.business', label: 'For which business (optional)', type: 'select', options: ['', 'digital', 'unit_trust', 'store'] },
  { key: 'notes', label: 'Notes', type: 'textarea' },
]

/** Fix / add one attendance entry (managers). The staff picker is added in front by the page. */
export const ATTENDANCE_FIELDS: FieldDef[] = [
  { key: 'due_date', label: 'Date', type: 'date', required: true },
  { key: 'status', label: 'Status', type: 'select', options: opts(ATTENDANCE_STATUSES), optionLabels: { in: 'Clocked in (no clock-out yet)', done: 'Worked (in & out)', absent: 'Absent' }, required: true },
  { key: 'meta.in', label: 'Clock in (HH:MM)', type: 'time' },
  { key: 'meta.out', label: 'Clock out (HH:MM)', type: 'time' },
  { key: 'notes', label: 'Note', type: 'textarea' },
]

export const HR_SETTINGS_FIELDS: FieldDef[] = [
  { key: 'meta.start_time', label: 'Work starts at', type: 'time', required: true },
  { key: 'meta.grace_min', label: 'Grace period (minutes)', type: 'number', required: true },
]

/** A candidate (Hiring). The job picker is added in front by the page. */
export const CANDIDATE_FIELDS: FieldDef[] = [
  { key: 'title', label: 'Candidate name', type: 'text', required: true },
  { key: 'status', label: 'Stage', type: 'select', options: opts(CANDIDATE_STAGES).filter(s => s !== 'hired'), required: true },
  { key: 'meta.email', label: 'Email', type: 'text' },
  { key: 'meta.phone', label: 'Phone', type: 'text' },
  { key: 'meta.source', label: 'Source', type: 'text', suggestions: ['JobStreet', 'LinkedIn', 'Indeed', 'Referral', 'Walk-in', 'Instagram', 'Facebook'] },
  { key: 'due_date', label: 'Next step date', type: 'date' },
  { key: 'notes', label: 'Notes', type: 'textarea' },
]

// ---------- dates & times (MYT) ----------
const MYT_MS = 8 * 3_600_000

/** Today's date and the time right now in Malaysia. */
export function nowMYT(): { date: string; time: string } {
  const iso = new Date(Date.now() + MYT_MS).toISOString()
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) }
}

export const isISODate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s))
export const isHHMM = (s: unknown): s is string => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s)

/** Add (or subtract) whole days to a 'YYYY-MM-DD' date. */
export function addDays(iso: string, n: number): string {
  const d = new Date(iso + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** 0 = Sunday … 6 = Saturday. */
export const weekday = (iso: string) => new Date(iso + 'T00:00:00Z').getUTCDay()
export const isWorkday = (iso: string) => weekday(iso) >= 1 && weekday(iso) <= 5

/** Monday of the week the date falls in. */
export const mondayOf = (iso: string) => addDays(iso, -((weekday(iso) + 6) % 7))

/** Working days (Mon–Fri) from start to end, both included. Public holidays are not skipped. */
export function workingDays(start: string, end: string): number {
  if (!isISODate(start) || !isISODate(end) || end < start) return 0
  let n = 0
  for (let d = start; d <= end && n < 400; d = addDays(d, 1)) if (isWorkday(d)) n++
  return n
}

/** The last `count` working days before `iso` (oldest first). */
export function workdaysBefore(iso: string, count: number): string[] {
  const out: string[] = []
  for (let d = addDays(iso, -1); out.length < count; d = addDays(d, -1)) if (isWorkday(d)) out.unshift(d)
  return out
}

export const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))

/** 'Mon 15 Dec' style label for a date. */
export function dayLabel(iso: string | null | undefined): string {
  if (!iso || !isISODate(iso)) return '—'
  return new Date(iso + 'T00:00:00Z').toLocaleDateString('en-MY', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
}

/** '15 Dec' or '15–19 Dec' for a leave range. */
export function rangeLabel(start: string | null | undefined, end: string | null | undefined): string {
  if (!start) return '—'
  const f = (iso: string) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-MY', { day: 'numeric', month: 'short', timeZone: 'UTC' })
  return !end || end === start ? f(start) : `${f(start)} – ${f(end)}`
}

// ---------- attendance maths ----------
/** Late = clocked in after start time + grace. late_min counts from the start time. */
export function lateness(inTime: string, s: HrSettings): { late: boolean; late_min: number } {
  const diff = minutes(inTime) - minutes(s.start_time)
  const late = diff > s.grace_min
  return { late, late_min: late ? diff : 0 }
}

/** Hours worked between two 'HH:MM' times, to 2 decimals (0 if out is before in). */
export function hoursBetween(inTime: string, outTime: string): number {
  const d = minutes(outTime) - minutes(inTime)
  return d > 0 ? Math.round((d / 60) * 100) / 100 : 0
}

// ---------- leave ----------
type MetaRow = { id: number; title: string; status: string; due_date: string | null; meta: Record<string, any> }

/** Is this approved leave covering the given date? */
export const leaveCovers = (r: MetaRow, iso: string) =>
  r.status === 'approved' && !!r.due_date && r.due_date <= iso && String(r.meta?.end_date || r.due_date) >= iso

/** Yearly entitlement of a staff member for a leave type (null = no fixed balance). */
export function entitlement(staff: MetaRow, type: string): number | null {
  if (type === 'Annual') return num(staff.meta?.annual_leave, DEFAULT_ANNUAL)
  if (type === 'Medical') return num(staff.meta?.medical_leave, DEFAULT_MEDICAL)
  return null
}

const num = (v: unknown, fallback: number) => {
  const n = Number(v)
  return v === null || v === undefined || v === '' || !Number.isFinite(n) ? fallback : n
}

/** Days of approved leave of one type taken by a staff member in a calendar year. */
export function usedDays(leaves: MetaRow[], staffId: number, type: string, year: string): number {
  return leaves
    .filter(l => Number(l.meta?.staff_id) === staffId && l.meta?.type === type && l.status === 'approved' && (l.due_date ?? '').startsWith(year))
    .reduce((s, l) => s + Number(l.meta?.days || 0), 0)
}

/** Which year the staff record's stored leave_left belongs to. */
export const leaveYearOf = (staff: MetaRow): string => String(staff.meta?.leave_year || '2026')

/** Annual days left: the staff record's leave_left when set (the owner may have typed a starting balance), else entitlement − used. */
export function annualLeft(staff: MetaRow, leaves: MetaRow[], year: string): number {
  const v = staff.meta?.leave_left
  // The stored number belongs to one year (meta.leave_year; balances typed before this existed are 2026's).
  if (v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v)) && leaveYearOf(staff) === year) return Number(v)
  return (entitlement(staff, 'Annual') ?? DEFAULT_ANNUAL) - usedDays(leaves, staff.id, 'Annual', year)
}

/** Days left of a type with a yearly entitlement (null = no fixed balance). */
export function daysLeft(staff: MetaRow, leaves: MetaRow[], type: string, year: string): number | null {
  if (type === 'Annual') return annualLeft(staff, leaves, year)
  const ent = entitlement(staff, type)
  return ent === null ? null : ent - usedDays(leaves, staff.id, type, year)
}

// ---------- linking a login to a staff record ----------
/** The staff record of a signed-in user: meta.username first, then the staff name = display name. */
export function matchStaff<T extends MetaRow>(staff: T[], user: { username: string; displayName: string }): T | null {
  const u = user.username.trim().toLowerCase()
  const byLogin = staff.find(s => String(s.meta?.username ?? '').trim().toLowerCase() === u)
  if (byLogin) return byLogin
  const name = user.displayName.trim().toLowerCase()
  // Name fallback only for records not already linked to some other login.
  return staff.find(s => !String(s.meta?.username ?? '').trim() && s.title.trim().toLowerCase() === name && s.status !== 'resigned') ?? null
}

/** A pill colour class for any HR status. */
export function pillFor(status: string): string {
  const s = (status || '').toLowerCase()
  if (s === 'in' || s === 'screening' || s === 'interview' || s === 'open') return 'open'
  if (s === 'offer' || s === 'paused' || s === 'probation' || s === 'on leave') return 'pending'
  if (s === 'hired' || s === 'done') return 'done'
  if (s === 'absent' || s === 'rejected' || s === 'late') return 'rejected'
  if (s === 'cancelled' || s === 'closed' || s === 'resigned' || s === 'applied') return 'nurture'
  return s
}
