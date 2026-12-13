import { addDays, addMonths, isISODate, isTime, mytInstant, todayMYT } from './calendar'
export { forLabel } from './calendar'

// Reminder rules shared by the Reminders tab, the top-bar bell and the 5-minute cron.
// A reminder is a `records` row: category 'reminder', due_date, meta.time 'HH:MM' (MYT),
// meta.for = 'me' (owner) | 'all' | a username, meta.repeat none|daily|weekly|monthly,
// meta.link (optional app path), status pending|sent|done.
//
//   pending → not yet announced.   sent → announced by Telegram, still to be ticked off.
//   done    → finished.            A repeating reminder never becomes done/sent: it rolls
//                                  forward to its next date and goes back to pending.

export type ReminderLike = { id: number; title: string; status: string; due_date: string | null; meta: Record<string, any> }

/** Time used when a reminder has no time set. */
export const DEFAULT_REMINDER_TIME = '09:00'

export const reminderTime = (r: ReminderLike) => (isTime(r.meta?.time) ? r.meta.time : DEFAULT_REMINDER_TIME)

/** The moment the reminder is due (ms), or null when it has no date. */
export function dueAt(r: ReminderLike): number | null {
  return isISODate(r.due_date) ? mytInstant(r.due_date, reminderTime(r)) : null
}

/** Still needs doing (pending or sent). */
export const isOpen = (r: ReminderLike) => (r.status || 'pending').toLowerCase() !== 'done'

/** Due now or overdue. */
export function isDue(r: ReminderLike, now = Date.now()): boolean {
  const t = dueAt(r)
  return t !== null && t <= now
}

export const repeatOf = (r: ReminderLike): 'none' | 'daily' | 'weekly' | 'monthly' => {
  const v = r.meta?.repeat
  return v === 'daily' || v === 'weekly' || v === 'monthly' ? v : 'none'
}

/**
 * Is this reminder meant for this person?
 *  • Owner/Admin: 'me' (or blank) + 'all' (+ anything addressed to their own username).
 *  • Everyone else: 'all' + their own username.
 */
export function isForUser(r: ReminderLike, user: { username: string; isAdmin: boolean }): boolean {
  const f = String(r.meta?.for ?? '').trim().toLowerCase()
  if (f === 'all') return true
  if (f === '' || f === 'me') return user.isAdmin
  return f === user.username.toLowerCase()
}

/**
 * The next date for a repeating reminder: one step after the current date, then keep
 * stepping until it is today or later (so a reminder missed for weeks doesn't fire
 * many times). Monthly repeats keep their original day (meta.anchor_day).
 */
export function nextOccurrence(r: ReminderLike, today = todayMYT()): string | null {
  const rep = repeatOf(r)
  if (rep === 'none' || !isISODate(r.due_date)) return null
  const anchor = Number(r.meta?.anchor_day) || Number(r.due_date.slice(8, 10))
  const step = (d: string) => (rep === 'daily' ? addDays(d, 1) : rep === 'weekly' ? addDays(d, 7) : addMonths(d, 1, anchor))
  let d = step(r.due_date)
  for (let i = 0; d < today && i < 1000; i++) d = step(d)
  // If it is due again later today but that time has already passed, push one more step.
  if (d === today && mytInstant(d, reminderTime(r)) <= Date.now()) d = step(d)
  return d
}

/**
 * The database change for "this reminder is finished" (by a person: status 'done',
 * or by the cron: status 'sent'). Repeats roll forward instead and stay pending.
 */
export function finishPatch(r: ReminderLike, how: 'done' | 'sent', by?: string): { status: string; due_date: string | null; meta: Record<string, any> } {
  const now = new Date().toISOString()
  const meta: Record<string, any> = { ...(r.meta ?? {}) }
  const next = nextOccurrence(r)
  if (how === 'done') { meta.done_at = now; if (by) meta.done_by = by }
  else meta.sent_at = now
  if (next) {
    if (repeatOf(r) === 'monthly' && !meta.anchor_day && isISODate(r.due_date)) meta.anchor_day = Number(r.due_date.slice(8, 10))
    return { status: 'pending', due_date: next, meta }
  }
  return { status: how, due_date: r.due_date, meta }
}

/** Short "when" text: "Today 3:00 PM", "Overdue · 12 Dec", "Tue 16 Dec 9:00 AM". */
export function whenText(r: ReminderLike): string {
  if (!isISODate(r.due_date)) return 'No date'
  const today = todayMYT()
  const t = isTime(r.meta?.time) ? ' ' + fmtTime(r.meta.time) : ''
  if (r.due_date === today) return `Today${t}`
  if (r.due_date === addDays(today, 1)) return `Tomorrow${t}`
  const d = new Date(r.due_date + 'T00:00:00Z').toLocaleDateString('en-MY', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
  return d + t
}

function fmtTime(t: string) {
  const [h, m] = t.split(':').map(Number)
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

/** Only allow in-app links ("/payroll"), never another website. */
export function safeLink(v: unknown): string | null {
  return typeof v === 'string' && /^\/(?!\/)[\w\-/?=&.#%]*$/.test(v) ? v : null
}
