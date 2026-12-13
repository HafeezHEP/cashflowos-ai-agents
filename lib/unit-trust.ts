import type { Rec } from './records'

// Unit Trust rules shared by the /unit-trust page, its server actions and Customer 360.
// Plain TypeScript, no database calls, so browser components can import it too.
//
// This is a RECORD-KEEPING tool for a unit trust consultant: who holds what, the
// commission earned, licence & CPD. It never shows fund performance and never advises.
//
// holding (category 'holding', always meta.business = 'unit_trust'):
//   title = client name; meta.customer_id (optional); meta.fund (free text); meta.fund_type;
//   amount = RM invested (or redeemed); due_date = transaction date; meta.txn initial|top-up|switch|redeem;
//   meta.sales_charge_pct; meta.share_pct; meta.commission (RM); meta.commission_manual;
//   meta.review_date; meta.cash_in_id (the linked Cash In commission row); status active|redeemed.

export const FUND_TYPES = ['Equity', 'Balanced', 'Bond', 'Money Market', 'Islamic Equity', 'Islamic Bond', 'Mixed Asset'] as const
export const TXN_TYPES = ['initial', 'top-up', 'switch', 'redeem'] as const
export type Txn = (typeof TXN_TYPES)[number]
export const TXN_LABEL: Record<Txn, string> = { initial: 'First investment', 'top-up': 'Top-up', switch: 'Switch', redeem: 'Redeem' }

export const LICENCE_STATUSES = ['active', 'renewing', 'expired'] as const
/** Days before a licence expires when a reminder is made. */
export const LICENCE_REMINDER_DAYS = [60, 30, 7] as const
/** A licence turns red when fewer than this many days are left. */
export const LICENCE_WARN_DAYS = 60

/** The settings row (category 'setting', title 'unit_trust'). */
export type UtSettings = { defaultSalesCharge: number; defaultShare: number; cpdTarget: number }
export const UT_DEFAULTS: UtSettings = { defaultSalesCharge: 5.5, defaultShare: 70, cpdTarget: 10 }

/** Cash In statuses that mean "not received yet". */
export const WAITING = ['waiting', 'pending', 'unpaid', 'overdue']
export const isWaiting = (status: string | null | undefined) => WAITING.includes((status || '').toLowerCase())

const num = (v: unknown) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}
export const round2 = (n: number) => Math.round(n * 100) / 100

/** Commission = invested amount × sales charge % × agent share %. A redeem earns nothing. */
export function workOutCommission(amount: number, salesChargePct: number, sharePct: number, txn: string = 'initial'): number {
  if (txn === 'redeem') return 0
  return round2(num(amount) * (num(salesChargePct) / 100) * (num(sharePct) / 100))
}

export const txnOf = (r: Pick<Rec, 'meta'>): Txn => {
  const t = String(r.meta?.txn ?? '')
  return (TXN_TYPES as readonly string[]).includes(t) ? (t as Txn) : 'initial'
}
export const commissionOf = (r: Pick<Rec, 'meta'>) => num(r.meta?.commission)

/**
 * How a holding moves the client's total invested:
 *   initial / top-up → + amount, redeem → − amount,
 *   switch → 0 (money moves between funds, the total stays the same),
 *   status 'redeemed' → 0 (fully cashed out, no longer counted).
 */
export function signedAmount(r: Rec): number {
  if ((r.status || '').toLowerCase() === 'redeemed') return 0
  const t = txnOf(r)
  if (t === 'switch') return 0
  return t === 'redeem' ? -num(r.amount) : num(r.amount)
}

export const isHolding = (r: Rec) => r.category === 'holding' && (r.meta?.business ?? 'unit_trust') === 'unit_trust'

/** The key that groups a client's holdings: the linked customer, else the name. */
export const clientKey = (r: Rec) =>
  r.meta?.customer_id ? `c${Number(r.meta.customer_id)}` : `n${String(r.title || '').trim().toLowerCase()}`

export type Client = {
  key: string
  name: string
  customerId: number | null
  holdings: Rec[]
  invested: number           // net of redeems, never below 0
  nextReview: string | null  // the soonest upcoming review, else the latest missed one
  reviewOverdue: boolean
}

/** Group holdings by client, biggest portfolio first. */
export function groupClients(holdings: Rec[], today: string): Client[] {
  const map = new Map<string, Client>()
  for (const h of holdings) {
    const k = clientKey(h)
    let c = map.get(k)
    if (!c) {
      c = {
        key: k,
        name: String(h.title || 'Unnamed client'),
        customerId: h.meta?.customer_id ? Number(h.meta.customer_id) : null,
        holdings: [],
        invested: 0,
        nextReview: null,
        reviewOverdue: false,
      }
      map.set(k, c)
    }
    c.holdings.push(h)
    c.invested += signedAmount(h)
  }
  for (const c of map.values()) {
    c.invested = Math.max(0, round2(c.invested))
    c.holdings.sort((a, b) => (b.due_date || '').localeCompare(a.due_date || ''))
    const reviews = c.holdings
      .filter(h => (h.status || '').toLowerCase() !== 'redeemed')
      .map(h => String(h.meta?.review_date || ''))
      .filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d))
      .sort()
    const upcoming = reviews.find(d => d >= today)
    c.nextReview = upcoming ?? reviews[reviews.length - 1] ?? null
    c.reviewOverdue = !upcoming && !!c.nextReview
  }
  return [...map.values()].sort((a, b) => b.invested - a.invested || a.name.localeCompare(b.name))
}

/** Total assets under management across every client (net of redeems). */
export const totalAum = (clients: Client[]) => round2(clients.reduce((s, c) => s + c.invested, 0))

/** The last `n` months as YYYY-MM, newest first. */
export function lastMonths(today: string, n = 12): string[] {
  const out: string[] = []
  let y = Number(today.slice(0, 4))
  let mo = Number(today.slice(5, 7))
  for (let i = 0; i < n; i++) {
    out.push(`${y}-${String(mo).padStart(2, '0')}`)
    mo -= 1
    if (mo === 0) { mo = 12; y -= 1 }
  }
  return out
}

/** "2026-12" → "Dec 2026". */
export const monthName = (ym: string) =>
  new Date(`${ym}-01T00:00:00Z`).toLocaleDateString('en-MY', { month: 'short', year: 'numeric', timeZone: 'UTC' })

/** Whole days from `from` to `to` (both YYYY-MM-DD). */
export const daysUntil = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)

/** Read the settings row's meta into typed values with safe fallbacks. */
export function readUtSettings(meta: Record<string, unknown> | null | undefined): UtSettings {
  const pick = (v: unknown, d: number, max: number) => {
    const n = Number(v)
    return v !== undefined && v !== null && v !== '' && Number.isFinite(n) && n >= 0 && n <= max ? n : d
  }
  return {
    defaultSalesCharge: pick(meta?.default_sales_charge, UT_DEFAULTS.defaultSalesCharge, 100),
    defaultShare: pick(meta?.default_share, UT_DEFAULTS.defaultShare, 100),
    cpdTarget: pick(meta?.cpd_target, UT_DEFAULTS.cpdTarget, 1000),
  }
}

/** What the "Record a sale" form edits (plain values, safe to pass to the browser). */
export type HoldingInput = {
  id?: number
  customerId?: number | null
  clientName: string
  fund: string
  fundType: string
  txn: string
  amount: number
  date: string
  salesCharge: number
  share: number
  commission: number
  commissionManual: boolean
  reviewDate: string
  notes: string
}

export function holdingToInput(r: Rec): HoldingInput {
  return {
    id: r.id,
    customerId: r.meta?.customer_id ? Number(r.meta.customer_id) : null,
    clientName: r.title,
    fund: String(r.meta?.fund ?? ''),
    fundType: String(r.meta?.fund_type ?? ''),
    txn: txnOf(r),
    amount: num(r.amount),
    date: r.due_date ?? '',
    salesCharge: num(r.meta?.sales_charge_pct),
    share: num(r.meta?.share_pct),
    commission: commissionOf(r),
    commissionManual: r.meta?.commission_manual === true,
    reviewDate: String(r.meta?.review_date ?? ''),
    notes: r.notes ?? '',
  }
}
