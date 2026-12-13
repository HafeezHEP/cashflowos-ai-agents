import type { Rec } from './records'

// Calendar helpers: Malaysia-time dates, month/week grids, and turning records
// (appointments, reminders, tasks, invoices, leave, documents) into calendar events.
// Plain TypeScript, no database calls, so pages, crons and the bell can share it.
// All dates are 'YYYY-MM-DD' strings in Malaysia time (MYT = UTC+8, no daylight saving).

export const TZ = 'Asia/Kuala_Lumpur'
const MYT_OFFSET_MS = 8 * 3_600_000
const DAY_MS = 86_400_000

/** Today's date in Malaysia. */
export const todayMYT = () => new Date(Date.now() + MYT_OFFSET_MS).toISOString().slice(0, 10)
/** The time right now in Malaysia, 'HH:MM'. */
export const nowTimeMYT = () => new Date(Date.now() + MYT_OFFSET_MS).toISOString().slice(11, 16)

export const isISODate = (s: unknown): s is string =>
  typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z'))
export const isTime = (s: unknown): s is string => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s)

const toDate = (iso: string) => new Date(iso + 'T00:00:00Z')
const fromDate = (d: Date) => d.toISOString().slice(0, 10)

export const addDays = (iso: string, n: number) => fromDate(new Date(toDate(iso).getTime() + n * DAY_MS))
export const daysBetween = (from: string, to: string) => Math.round((toDate(to).getTime() - toDate(from).getTime()) / DAY_MS)

/** Same day-of-month `n` months later, clamped to the month's last day (31 Jan + 1 → 28/29 Feb). */
export function addMonths(iso: string, n: number, anchorDay?: number): string {
  const d = toDate(iso)
  const day = anchorDay ?? d.getUTCDate()
  const first = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1))
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate()
  first.setUTCDate(Math.min(day, last))
  return fromDate(first)
}

/** Monday on or before this date (weeks start on Monday). */
export const startOfWeek = (iso: string) => addDays(iso, -((toDate(iso).getUTCDay() + 6) % 7))
export const startOfMonth = (iso: string) => iso.slice(0, 8) + '01'
export const endOfMonth = (iso: string) => addDays(addMonths(startOfMonth(iso), 1), -1)

/** The exact moment (ms since epoch) of a MYT date + 'HH:MM' time. */
export function mytInstant(date: string, time = '00:00'): number {
  return Date.parse(`${date}T${isTime(time) ? time : '00:00'}:00+08:00`)
}

/** "Sat 13 Dec" style label. */
export function dayLabel(iso: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) {
  return toDate(iso).toLocaleDateString('en-MY', { ...opts, timeZone: 'UTC' })
}
export const monthLabel = (iso: string) => toDate(iso).toLocaleDateString('en-MY', { month: 'long', year: 'numeric', timeZone: 'UTC' })

/** '14:30' → '2:30 PM'. */
export function timeLabel(t?: string | null): string {
  if (!isTime(t)) return ''
  const [h, m] = t.split(':').map(Number)
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

/** End time of a slot, 'HH:MM' (capped at 23:59). */
export function endTime(start: string, minutes: number): string {
  const [h, m] = start.split(':').map(Number)
  const total = Math.min(h * 60 + m + Math.max(0, minutes), 23 * 60 + 59)
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

// ---------- the visible range ----------
export type CalView = 'month' | 'week'
export type CalRange = { view: CalView; anchor: string; from: string; to: string; days: string[]; prev: string; next: string; title: string }

/** Work out which days to show for ?view=…&d=… */
export function calRange(view: CalView, anchor: string): CalRange {
  if (view === 'week') {
    const from = startOfWeek(anchor)
    const days = Array.from({ length: 7 }, (_, i) => addDays(from, i))
    const to = days[6]
    const title = `${dayLabel(from, { day: 'numeric', month: 'short' })} – ${dayLabel(to, { day: 'numeric', month: 'short', year: 'numeric' })}`
    return { view, anchor, from, to, days, prev: addDays(anchor, -7), next: addDays(anchor, 7), title }
  }
  const from = startOfWeek(startOfMonth(anchor))
  const last = endOfMonth(anchor)
  const to = addDays(startOfWeek(last), 6)
  const days = Array.from({ length: daysBetween(from, to) + 1 }, (_, i) => addDays(from, i))
  return { view, anchor, from, to, days, prev: addMonths(anchor, -1), next: addMonths(anchor, 1), title: monthLabel(anchor) }
}

// ---------- events ----------
export type EventKind = 'appointment' | 'reminder' | 'task' | 'invoice' | 'leave' | 'doc' | 'busy'

export type CalEvent = {
  key: string
  kind: EventKind
  date: string
  time?: string
  end?: string
  title: string
  sub?: string
  href?: string
  biz?: string | null
  status?: string
  sample?: boolean
}

/** Each kind's label, colour and the tab whose view right lets you see it. */
export const KINDS: Record<EventKind, { label: string; tab: string | null }> = {
  appointment: { label: 'Appointments', tab: 'appointments' },
  reminder: { label: 'Reminders', tab: 'reminders' },
  task: { label: 'Tasks due', tab: 'tasks' },
  invoice: { label: 'Invoices due', tab: 'invoices' },
  leave: { label: 'Staff leave', tab: 'leave' },
  doc: { label: 'Document expiries', tab: 'documents' },
  busy: { label: 'Google (busy)', tab: null },
}

const st = (r: Rec) => (r.status || '').toLowerCase()
const money = (n: number) => 'RM ' + Number(n || 0).toLocaleString('en-MY', { maximumFractionDigits: 2 })
const inRange = (d: string | null | undefined, from: string, to: string): d is string => !!d && d >= from && d <= to

/**
 * Turn records into events between `from` and `to` (inclusive). `allow(kind)` says
 * whether this user may see that kind (permission check is done by the caller).
 */
export function recordsToEvents(rows: Rec[], from: string, to: string, allow: (k: EventKind) => boolean): CalEvent[] {
  const out: CalEvent[] = []
  for (const r of rows) {
    const s = st(r)
    const base = { biz: r.meta?.business ?? null, sample: r.meta?.sample === true, status: s }
    switch (r.category) {
      case 'appointment':
        if (!allow('appointment') || !inRange(r.due_date, from, to)) break
        out.push({
          ...base, key: `a${r.id}`, kind: 'appointment', date: r.due_date,
          time: isTime(r.meta?.time) ? r.meta.time : undefined,
          end: isTime(r.meta?.time) ? endTime(r.meta.time, Number(r.meta?.duration_min) || 60) : undefined,
          title: r.title, sub: [r.meta?.customer, r.meta?.location].filter(Boolean).join(' · '), href: `/appointments?edit=${r.id}`,
        })
        break
      case 'reminder':
        if (!allow('reminder') || s === 'done' || !inRange(r.due_date, from, to)) break
        out.push({ ...base, key: `r${r.id}`, kind: 'reminder', date: r.due_date, time: isTime(r.meta?.time) ? r.meta.time : undefined, title: r.title, sub: forLabel(r.meta?.for), href: '/reminders' })
        break
      case 'task':
        if (!allow('task') || s !== 'open' || !inRange(r.due_date, from, to)) break
        out.push({ ...base, key: `t${r.id}`, kind: 'task', date: r.due_date, title: r.title, sub: r.meta?.owner ? `Who: ${r.meta.owner}` : undefined, href: '/tasks' })
        break
      case 'invoice':
        if (!allow('invoice') || (s !== 'sent' && s !== 'overdue') || !inRange(r.due_date, from, to)) break
        out.push({ ...base, key: `i${r.id}`, kind: 'invoice', date: r.due_date, title: `${r.meta?.number ? r.meta.number + ' · ' : ''}${r.title}`, sub: `${money(r.amount)} due`, href: '/invoices' })
        break
      case 'doc':
        if (!allow('doc') || !inRange(r.due_date, from, to)) break
        out.push({ ...base, key: `d${r.id}`, kind: 'doc', date: r.due_date, title: `${r.title} expires`, sub: r.meta?.type, href: '/documents' })
        break
      case 'leave': {
        if (!allow('leave') || s !== 'approved' || !isISODate(r.due_date)) break
        const end = isISODate(r.meta?.end_date) && r.meta.end_date >= r.due_date ? r.meta.end_date : r.due_date
        if (end < from || r.due_date > to) break
        // One chip per working day (Mon–Fri) of leave inside the visible range (capped for safety).
        // A leave row's title is the staff member's name.
        let d = r.due_date < from ? from : r.due_date
        for (let i = 0; d <= end && d <= to && i < 62; i++, d = addDays(d, 1)) {
          const dow = toDate(d).getUTCDay()
          if (d !== r.due_date && (dow === 0 || dow === 6)) continue
          out.push({ ...base, key: `l${r.id}-${d}`, kind: 'leave', date: d, title: `${r.title} on leave`, sub: r.meta?.type, href: '/leave' })
        }
        break
      }
    }
  }
  return out
}

/** Sort: all-day items first, then by start time, then by title. */
export function sortEvents(a: CalEvent, b: CalEvent) {
  const ta = a.time ?? '', tb = b.time ?? ''
  if (ta !== tb) return ta < tb ? -1 : 1
  return a.title.localeCompare(b.title)
}

export function groupByDay(events: CalEvent[]): Map<string, CalEvent[]> {
  const map = new Map<string, CalEvent[]>()
  for (const e of events) {
    const list = map.get(e.date) ?? []
    list.push(e)
    map.set(e.date, list)
  }
  for (const list of map.values()) list.sort(sortEvents)
  return map
}

/** "For me" / "For everyone" / "For aisyah". */
export function forLabel(f: unknown): string {
  if (f === 'all') return 'For everyone'
  if (!f || f === 'me') return 'For the owner'
  return `For ${String(f)}`
}
