import { rm, getFunnel, type Rec } from './records'
import { isQuote, isOverdueInvoice } from './invoices'
import { can, TAB_DEFS, type SessionUser } from './perms'

// Numbers for the 3D World dashboard: one "district" per menu group. Each district
// only shows figures from tabs this person is allowed to view; a district with no
// viewable tab is shown locked (the island is still there, its numbers are not).

export type DistrictKey = 'dashboard' | 'marketing' | 'operations' | 'finance' | 'robot'
export type Stat = { label: string; value: string; tone?: 'good' | 'warn' | 'bad' }
export type District = {
  key: DistrictKey
  name: string
  tagline: string
  locked: boolean
  headline: Stat | null
  stats: Stat[]
  links: { href: string; label: string }[]
  alerts: number
}
/** Plain numbers that shape the 3D landmarks (all 0 when a district is locked). */
export type WorldShape = {
  funnel: number[] // views, leads, appointments, closed, nurture → billboard bars
  crates: number // open tasks → crates by the warehouse
  lateCrates: number // late supplier deliveries → red crates
  lowStock: number // → warning light on the warehouse roof
  coinIn: number // this month's cash in vs out → coin stack heights (0..1)
  coinOut: number
  overdue: number // overdue invoices → red glow on the vault
  waiting: number // approvals waiting → robot eyes turn red
  robots: number // AI employees → drones circling the robot
}

const DONE = new Set(['done', 'paid', 'closed', 'cancelled', 'reversed', 'resigned'])
const st = (r: Rec) => (r.status || '').toLowerCase()
const sum = (rows: Rec[]) => rows.reduce((s, r) => s + Number(r.amount || 0), 0)
const days = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000)

export function buildWorld(
  user: SessionUser,
  rows: Rec[],
  today: string,
  extra: { waiting: number; robots: number; runs7d: number },
): { districts: District[]; shape: WorldShape } {
  const v = (tab: string) => can(user, tab, 'view')
  const linksFor = (group: string) => TAB_DEFS.filter((t) => t.group === group && v(t.key)).map((t) => ({ href: t.href, label: t.label }))
  const month = today.slice(0, 7)
  const inMonth = (r: Rec) => (r.due_date || r.created_at || '').slice(0, 7) === month
  const shape: WorldShape = { funnel: [0, 0, 0, 0, 0], crates: 0, lateCrates: 0, lowStock: 0, coinIn: 0, coinOut: 0, overdue: 0, waiting: 0, robots: 0 }

  // ── Dashboard hub ──────────────────────────────────────────────────────────
  const cat = (c: string) => rows.filter((r) => r.category === c)
  const cashInAll = sum(cat('cash_in')), cashOutAll = sum(cat('cash_out'))
  const owed =
    sum(cat('cash_in').filter((r) => ['waiting', 'overdue', 'unpaid', 'pending'].includes(st(r)))) +
    sum(cat('invoice').filter((r) => !isQuote(r) && ['sent', 'overdue'].includes(st(r))))
  const hub: District = {
    key: 'dashboard', name: 'Dashboard', tagline: 'The whole business at a glance', locked: false,
    headline: { label: 'Net', value: rm(cashInAll - cashOutAll), tone: cashInAll >= cashOutAll ? 'good' : 'bad' },
    stats: [
      { label: 'Cash In', value: rm(cashInAll) },
      { label: 'Cash Out', value: rm(cashOutAll) },
      { label: 'Who owes me', value: rm(owed), tone: owed > 0 ? 'warn' : undefined },
      { label: 'Needs your YES', value: String(extra.waiting), tone: extra.waiting ? 'bad' : 'good' },
    ],
    links: [{ href: '/', label: 'Classic dashboard' }],
    alerts: extra.waiting,
  }

  // ── Marketing ──────────────────────────────────────────────────────────────
  const mk: District = { key: 'marketing', name: 'Marketing', tagline: 'Leads, customers and content', locked: false, headline: null, stats: [], links: linksFor('Marketing'), alerts: 0 }
  if (v('leads')) {
    const f = getFunnel(rows)
    shape.funnel = [f.views, f.leads, f.appointments, f.closed, f.nurture]
    const newLeads = cat('lead').filter((r) => (r.created_at || '').slice(0, 7) === month).length
    mk.headline = { label: 'New leads this month', value: String(newLeads) }
    mk.stats.push(
      { label: 'Leads in the river', value: String(f.leads) },
      { label: 'Appointments', value: String(f.appointments) },
      { label: 'Closed', value: String(f.closed), tone: 'good' },
    )
  }
  if (v('customers')) mk.stats.push({ label: 'Customers', value: String(cat('customer').length) })
  if (v('content')) {
    const sched = cat('content').filter((r) => st(r) === 'scheduled').length
    mk.stats.push({ label: 'Posts scheduled', value: String(sched) })
    if (!mk.headline) mk.headline = { label: 'Posts scheduled', value: String(sched) }
  }

  // ── Operations ─────────────────────────────────────────────────────────────
  const op: District = { key: 'operations', name: 'Operations', tagline: 'Tasks, stock, staff, orders and papers', locked: false, headline: null, stats: [], links: linksFor('Operations'), alerts: 0 }
  if (v('tasks')) {
    const open = cat('task').filter((r) => !DONE.has(st(r)))
    const late = open.filter((r) => r.due_date && r.due_date < today).length
    shape.crates = open.length
    op.headline = { label: 'Open tasks', value: String(open.length) }
    op.stats.push({ label: 'Tasks overdue', value: String(late), tone: late ? 'bad' : 'good' })
    op.alerts += late
  }
  if (v('inventory')) {
    const svc = (r: Rec) => String(r.meta?.kind || '').toLowerCase() === 'service'
    const low = cat('product').filter((r) => st(r) !== 'inactive' && !svc(r) && r.meta?.stock != null && r.meta?.stock !== '' && Number(r.meta.stock) <= Number(r.meta?.reorder ?? 0)).length
    shape.lowStock = low
    op.stats.push({ label: 'Low on stock', value: String(low), tone: low ? 'warn' : 'good' })
    op.alerts += low
  }
  if (v('purchase-orders')) {
    const late = cat('po').filter((r) => st(r) === 'ordered' && r.due_date && r.due_date < today).length
    shape.lateCrates = late
    op.stats.push({ label: 'Late deliveries', value: String(late), tone: late ? 'bad' : 'good' })
    op.alerts += late
  }
  if (v('documents')) {
    const exp = cat('doc').filter((r) => r.due_date && !DONE.has(st(r)) && days(today, r.due_date) <= 30).length
    op.stats.push({ label: 'Papers expiring (30 days)', value: String(exp), tone: exp ? 'warn' : 'good' })
    op.alerts += exp
  }
  if (v('staff')) op.stats.push({ label: 'Active staff', value: String(cat('staff').filter((r) => st(r) !== 'resigned').length) })

  // ── Finance ────────────────────────────────────────────────────────────────
  const fi: District = { key: 'finance', name: 'Finance', tagline: 'Money in, money out, invoices and payroll', locked: false, headline: null, stats: [], links: linksFor('Finance'), alerts: 0 }
  const mIn = v('cash-in') ? sum(cat('cash_in').filter(inMonth)) : 0
  const mOut = v('cash-out') ? sum(cat('cash_out').filter(inMonth)) : 0
  if (v('cash-in')) fi.stats.push({ label: 'Cash in this month', value: rm(mIn), tone: 'good' })
  if (v('cash-out')) fi.stats.push({ label: 'Cash out this month', value: rm(mOut) })
  if (v('cash-in') && v('cash-out')) fi.headline = { label: 'Net this month', value: rm(mIn - mOut), tone: mIn >= mOut ? 'good' : 'bad' }
  const top = Math.max(mIn, mOut, 1)
  shape.coinIn = mIn / top
  shape.coinOut = mOut / top
  if (v('invoices')) {
    const od = cat('invoice').filter((r) => isOverdueInvoice(r, today))
    const quotes = cat('invoice').filter((r) => isQuote(r) && st(r) === 'sent').length
    shape.overdue = od.length
    fi.stats.push(
      { label: 'Overdue invoices', value: od.length ? `${od.length} · ${rm(sum(od))}` : '0', tone: od.length ? 'bad' : 'good' },
      { label: 'Quotes waiting', value: String(quotes) },
    )
    fi.alerts += od.length
    if (!fi.headline) fi.headline = { label: 'Overdue invoices', value: String(od.length), tone: od.length ? 'bad' : 'good' }
  }
  if (v('payroll')) {
    const slips = cat('payroll').filter((r) => r.meta?.month === month)
    const paid = slips.length > 0 && slips.every((r) => st(r) === 'paid')
    fi.stats.push({ label: 'Payroll this month', value: !slips.length ? 'Not run' : paid ? 'Paid' : 'Not paid', tone: paid ? 'good' : 'warn' })
  }
  if (v('approvals')) fi.stats.push({ label: 'Needs your YES', value: String(extra.waiting), tone: extra.waiting ? 'bad' : 'good' })

  // ── Robot ──────────────────────────────────────────────────────────────────
  const ro: District = { key: 'robot', name: 'Robot', tagline: 'Your AI employees and the vault', locked: false, headline: null, stats: [], links: linksFor('Robot'), alerts: 0 }
  if (v('employees')) {
    shape.robots = extra.robots
    shape.waiting = extra.waiting
    ro.headline = { label: 'AI employees', value: String(extra.robots) }
    ro.stats.push(
      { label: 'Waiting on your YES', value: String(extra.waiting), tone: extra.waiting ? 'bad' : 'good' },
      { label: 'Robot runs (7 days)', value: String(extra.runs7d) },
    )
    ro.alerts += extra.waiting
  }
  if (v('vault')) ro.stats.push({ label: 'Vault', value: 'Files & receipts' })

  for (const d of [mk, op, fi, ro]) d.locked = d.links.length === 0
  return { districts: [hub, mk, op, fi, ro], shape }
}
