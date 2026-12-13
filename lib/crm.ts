import { LEAD_STAGES, type Rec } from './records'
import { CLOSED as INVOICE_CLOSED, isQuote } from './invoices'

// Shared rules for the CRM pages (Pipeline + Customers + Customer 360).
// Plain functions, no database calls, so pages and server actions can both use them.

export type LeadStage = (typeof LEAD_STAGES)[number]

/** Friendly names for each pipeline stage (column headings). */
export const STAGE_LABEL: Record<LeadStage, string> = {
  new: 'New',
  contacted: 'Contacted',
  appointment: 'Appointment',
  closed: 'Closed (won)',
  nurture: 'Nurture',
}

/** The stage a lead is at; anything unknown counts as 'new' so it still shows on the board. */
export function stageOf(r: Pick<Rec, 'status'>): LeadStage {
  const s = (r.status || '').toLowerCase()
  return (LEAD_STAGES as readonly string[]).includes(s) ? (s as LeadStage) : 'new'
}

/** Open = still being worked: new, contacted or appointment. */
export const isOpenLead = (r: Pick<Rec, 'status'>) => ['new', 'contacted', 'appointment'].includes(stageOf(r))

/** Potential RM for a lead: prefer meta.potential, else the row amount. */
export const potential = (r: Rec) => Number(r.meta?.potential ?? r.amount ?? 0) || 0

/** How much a customer owes: prefer meta.owes, else the row amount. */
export const owes = (r: Rec) => Number(r.meta?.owes ?? r.amount ?? 0) || 0

/** Lower-case + trimmed, for case-insensitive name matching. */
export const norm = (s: unknown) => String(s ?? '').trim().toLowerCase()

/** Just the digits of a phone number, with a Malaysian 0 turned into 60 (for wa.me links). */
export function waDigits(phone: unknown): string {
  const d = String(phone ?? '').replace(/\D/g, '')
  if (!d) return ''
  if (d.startsWith('60')) return d
  if (d.startsWith('0')) return '6' + d
  return d
}

/** The "Book appointment" prefill link for the Appointments tab. Empty values are left out. */
export function bookLink(p: { with?: string; email?: string; phone?: string; lead?: number; customer?: number; biz?: string }): string {
  const q = new URLSearchParams({ new: '1' })
  for (const [k, v] of Object.entries(p)) {
    if (v !== undefined && v !== null && String(v).trim() !== '') q.set(k, String(v))
  }
  return `/appointments?${q.toString()}`
}

/** The day a lead was won: meta.closed_at (set when moved to Closed) or, for older rows, created_at. */
export const wonOn = (r: Rec) => String(r.meta?.closed_at || r.created_at || '').slice(0, 10)

// ── Customer 360 timeline ────────────────────────────────────────────────────

export type TimelineKind = 'invoice' | 'payment' | 'appointment' | 'lead'
export type TimelineItem = {
  kind: TimelineKind
  id: number
  date: string        // YYYY-MM-DD (or '' when unknown)
  title: string
  amount: number | null
  status: string
  href: string        // the tab it lives in
  label: string       // short pill text: "Invoice", "Quote", "Payment"…
}

/** Which tab (permission key) each timeline kind belongs to. */
export const KIND_TAB: Record<TimelineKind, string> = {
  invoice: 'invoices',
  payment: 'cash-in',
  appointment: 'appointments',
  lead: 'leads',
}

const WAITING = new Set(['waiting', 'unpaid', 'overdue', 'pending'])

/** Every record that belongs to one customer, matched by id links or by name / company. */
export function customerRecords(c: Rec, rows: Rec[]) {
  const names = new Set([norm(c.title), norm(c.meta?.company)].filter(Boolean))
  const named = (v: unknown) => names.has(norm(v))
  const invoices = rows.filter(r => r.category === 'invoice' && named(r.title))
  const payments = rows.filter(r => r.category === 'cash_in' && named(r.meta?.customer))
  const appointments = rows.filter(
    r => r.category === 'appointment' && (Number(r.meta?.customer_id) === c.id || named(r.meta?.customer)),
  )
  const leadId = Number(c.meta?.lead_id)
  const lead = leadId ? rows.find(r => r.id === leadId && r.category === 'lead') ?? null : null
  return { invoices, payments, appointments, lead }
}

/** The merged timeline, newest first. `allowed` filters out kinds the user cannot view. */
export function customerTimeline(c: Rec, rows: Rec[], allowed: (k: TimelineKind) => boolean): TimelineItem[] {
  const { invoices, payments, appointments, lead } = customerRecords(c, rows)
  const out: TimelineItem[] = []
  const day = (r: Rec) => String(r.due_date || r.created_at || '').slice(0, 10)
  if (allowed('invoice'))
    for (const r of invoices)
      out.push({
        kind: 'invoice', id: r.id, date: String(r.meta?.paid_on || r.created_at || r.due_date || '').slice(0, 10),
        title: `${r.meta?.number ? r.meta.number + ' · ' : ''}${r.meta?.items || r.title}`,
        amount: Number(r.amount || 0), status: r.status, href: '/invoices', label: isQuote(r) ? 'Quote' : 'Invoice',
      })
  if (allowed('payment'))
    for (const r of payments)
      out.push({ kind: 'payment', id: r.id, date: day(r), title: r.title, amount: Number(r.amount || 0), status: r.status, href: '/cash-in', label: 'Payment' })
  if (allowed('appointment'))
    for (const r of appointments)
      out.push({
        kind: 'appointment', id: r.id, date: r.due_date || day(r),
        title: `${r.meta?.time ? r.meta.time + ' · ' : ''}${r.title}`,
        amount: null, status: r.status, href: '/appointments', label: 'Appointment',
      })
  if (allowed('lead') && lead)
    out.push({
      kind: 'lead', id: lead.id, date: String(lead.created_at || '').slice(0, 10),
      title: `Came in as a lead${lead.meta?.source ? ` from ${lead.meta.source}` : ''}`,
      amount: potential(lead) || null, status: lead.status, href: '/leads', label: 'Lead',
    })
  return out.sort((a, b) => b.date.localeCompare(a.date))
}

/** Lifetime paid, still outstanding, and the next scheduled appointment for one customer. */
export function customerTotals(c: Rec, rows: Rec[], today: string) {
  const { invoices, payments, appointments } = customerRecords(c, rows)
  const paid = payments.filter(r => !WAITING.has(norm(r.status))).reduce((s, r) => s + Number(r.amount || 0), 0)
  // Unpaid = invoices sent but not paid/cancelled (a paid invoice already shows up as a Cash In
  // payment) + Cash In entries still waiting that aren't tied to an invoice.
  const openInv = invoices.filter(r => !isQuote(r) && !INVOICE_CLOSED.has(norm(r.status)) && norm(r.status) !== 'draft')
  const waiting = payments.filter(r => WAITING.has(norm(r.status)) && !r.meta?.invoice_id)
  const computed = [...openInv, ...waiting].reduce((s, r) => s + Number(r.amount || 0), 0)
  const outstanding = computed || owes(c)
  const next =
    appointments
      .filter(r => norm(r.status) === 'scheduled' && (r.due_date || '') >= today)
      .sort((a, b) => `${a.due_date} ${a.meta?.time || ''}`.localeCompare(`${b.due_date} ${b.meta?.time || ''}`))[0] ?? null
  return { paid, outstanding, next }
}
