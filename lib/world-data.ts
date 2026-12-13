import { rm, getFunnel, LEAD_STAGES, type Rec } from './records'
import { isQuote, isOverdueInvoice } from './invoices'
import { isOpenLead, potential, stageOf } from './crm'
import { signedAmount } from './unit-trust'
import { can, TAB_DEFS, HIDDEN_BY_DEFAULT, type SessionUser } from './perms'

// Numbers for the 3D World dashboard: one "district" (island) per menu group. Each
// district only shows figures from tabs this person is allowed to view; a district
// with no viewable tab is shown locked (the island is still there, its numbers are not).
// Tabs the Admin switched off (Admin → Modules) count as not viewable here too.

/** Island keys. 'operations' is the ERP group (the key stays for the 3D scene). */
export type DistrictKey = 'dashboard' | 'crm' | 'marketing' | 'operations' | 'hr' | 'finance' | 'robot'
/** Which menu group (lib/perms.ts TAB_DEFS.group) each island stands for. */
export const DISTRICT_GROUP: Record<Exclude<DistrictKey, 'dashboard'>, string> = {
  crm: 'CRM', marketing: 'Marketing', operations: 'ERP', hr: 'HR', finance: 'Finance', robot: 'Robot',
}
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
  crm: {
    leads: number // open leads (new + contacted + appointment)
    stages: number[] // lead count per stage, LEAD_STAGES order → stepping stones
    appointmentsToday: number // → one lit lantern each (max 8)
  }
  hr: {
    team: number // active staff → little people (max 12)
    offToday: number // on approved leave today → dimmed people
    pendingApprovals: number // leave + claims waiting → notice board glows amber
  }
}

const DONE = new Set(['done', 'paid', 'closed', 'cancelled', 'reversed', 'resigned'])
const st = (r: Rec) => (r.status || '').toLowerCase()
const sum = (rows: Rec[]) => rows.reduce((s, r) => s + Number(r.amount || 0), 0)
const days = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000)
const addDays = (iso: string, n: number) => {
  const d = new Date(iso + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
const int = (n: number) => n.toLocaleString('en-MY')

export function buildWorld(
  user: SessionUser,
  rows: Rec[],
  today: string,
  extra: { waiting: number; robots: number; runs7d: number; hiddenTabs?: string[] },
): { districts: District[]; shape: WorldShape } {
  const hidden = extra.hiddenTabs ?? HIDDEN_BY_DEFAULT
  const v = (tab: string) => !hidden.includes(tab) && can(user, tab, 'view')
  const linksFor = (group: string) => TAB_DEFS.filter((t) => t.group === group && v(t.key)).map((t) => ({ href: t.href, label: t.label }))
  const month = today.slice(0, 7)
  const inMonth = (r: Rec) => (r.due_date || r.created_at || '').slice(0, 7) === month
  const weekAgo = addDays(today, -6) // the last 7 days, today included
  const in7 = (r: Rec) => !!r.due_date && r.due_date >= weekAgo && r.due_date <= today
  const shape: WorldShape = {
    funnel: [0, 0, 0, 0, 0], crates: 0, lateCrates: 0, lowStock: 0, coinIn: 0, coinOut: 0, overdue: 0, waiting: 0, robots: 0,
    crm: { leads: 0, stages: LEAD_STAGES.map(() => 0), appointmentsToday: 0 },
    hr: { team: 0, offToday: 0, pendingApprovals: 0 },
  }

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

  // ── CRM ────────────────────────────────────────────────────────────────────
  const crm: District = { key: 'crm', name: 'CRM', tagline: 'Pipeline, customers, appointments and unit trust', locked: false, headline: null, stats: [], links: linksFor('CRM'), alerts: 0 }
  if (v('leads')) {
    const leads = cat('lead')
    const open = leads.filter(isOpenLead)
    shape.crm.leads = open.length
    shape.crm.stages = LEAD_STAGES.map((s) => leads.filter((r) => stageOf(r) === s).length)
    crm.headline = { label: 'Open leads', value: int(open.length) }
    crm.stats.push({ label: 'Pipeline value', value: rm(open.reduce((s, r) => s + potential(r), 0)) })
  }
  if (v('appointments')) {
    const appts = cat('appointment').filter((r) => !['cancelled', 'no-show'].includes(st(r)))
    const mon = addDays(today, -((new Date(today + 'T00:00:00Z').getUTCDay() + 6) % 7))
    const sun = addDays(mon, 6)
    const todayN = appts.filter((r) => r.due_date === today).length
    const weekN = appts.filter((r) => !!r.due_date && r.due_date >= mon && r.due_date <= sun).length
    shape.crm.appointmentsToday = todayN
    crm.stats.push(
      { label: 'Appointments today', value: String(todayN), tone: todayN ? 'warn' : undefined },
      { label: 'Appointments this week', value: String(weekN) },
    )
    if (!crm.headline) crm.headline = { label: 'Appointments today', value: String(todayN) }
  }
  if (v('unit-trust')) {
    // Money under management: every active holding row; a redemption takes money out.
    // Same rule as the Unit Trust tab (switches move money, they don't add it).
    const aum = cat('holding').reduce((s, r) => s + signedAmount(r), 0)
    crm.stats.push({ label: 'Unit trust invested', value: rm(Math.max(aum, 0)) })
    if (!crm.headline) crm.headline = { label: 'Unit trust invested', value: rm(Math.max(aum, 0)) }
  }
  if (v('customers')) {
    const custs = cat('customer')
    const fresh = custs.filter((r) => (r.created_at || '').slice(0, 7) === month).length
    crm.stats.push({ label: 'New customers this month', value: String(fresh), tone: fresh ? 'good' : undefined })
    if (!crm.headline) crm.headline = { label: 'Customers', value: int(custs.length) }
  }

  // ── Marketing ──────────────────────────────────────────────────────────────
  const mk: District = { key: 'marketing', name: 'Marketing', tagline: 'Content, social accounts and websites', locked: false, headline: null, stats: [], links: linksFor('Marketing'), alerts: 0 }
  {
    // The billboard: views need Content, the lead stages need the Pipeline tab.
    const f = getFunnel(rows)
    shape.funnel = [v('content') ? f.views : 0, ...(v('leads') ? [f.leads, f.appointments, f.closed, f.nurture] : [0, 0, 0, 0])]
  }
  if (v('websites')) {
    const visitors = cat('traffic').filter(in7).reduce((s, r) => s + Number(r.meta?.visitors || 0), 0)
    const sales = cat('cash_in').filter((r) => r.meta?.source === 'website' && in7(r))
    mk.headline = { label: 'Website visitors (7 days)', value: int(visitors) }
    mk.stats.push({ label: 'Website sales (7 days)', value: sales.length ? `${sales.length} · ${rm(sum(sales))}` : '0', tone: sales.length ? 'good' : undefined })
  }
  if (v('social')) {
    const followers = cat('social').reduce((s, r) => s + Number(r.meta?.followers || 0), 0)
    mk.stats.push({ label: 'Followers (all accounts)', value: int(followers) })
    if (!mk.headline) mk.headline = { label: 'Followers', value: int(followers) }
  }
  if (v('content')) {
    const sched = cat('content').filter((r) => st(r) === 'scheduled').length
    mk.stats.push({ label: 'Posts scheduled', value: String(sched) })
    if (!mk.headline) mk.headline = { label: 'Posts scheduled', value: String(sched) }
  }

  // ── ERP (internal key: operations) ─────────────────────────────────────────
  const op: District = { key: 'operations', name: 'ERP', tagline: 'Tasks, stock, orders and papers', locked: false, headline: null, stats: [], links: linksFor('ERP'), alerts: 0 }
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

  // ── HR ─────────────────────────────────────────────────────────────────────
  const hr: District = { key: 'hr', name: 'HR', tagline: 'Your people: leave, attendance, claims and hiring', locked: false, headline: null, stats: [], links: linksFor('HR'), alerts: 0 }
  const team = cat('staff').filter((r) => st(r) !== 'resigned')
  const teamIds = new Set(team.map((r) => r.id))
  const sid = (r: Rec) => Number(r.meta?.staff_id)
  if (v('staff')) {
    shape.hr.team = team.length
    hr.headline = { label: 'Team', value: String(team.length) }
  }
  if (v('leave')) {
    const covers = (r: Rec) => st(r) === 'approved' && !!r.due_date && r.due_date <= today && String(r.meta?.end_date || r.due_date) >= today
    const off = new Set(cat('leave').filter(covers).map(sid).filter((id) => teamIds.has(id))).size
    shape.hr.offToday = off
    hr.stats.push({ label: 'Off today (leave)', value: String(off) })
  }
  if (v('attendance')) {
    const inToday = new Set(cat('attendance').filter((r) => r.due_date === today && st(r) !== 'absent').map(sid)).size
    hr.stats.push({ label: 'Clocked in today', value: inToday && team.length && v('staff') ? `${inToday} of ${team.length}` : String(inToday) })
  }
  {
    const pendLeave = v('leave') ? cat('leave').filter((r) => st(r) === 'pending').length : 0
    const pendClaims = v('claims') ? cat('claim').filter((r) => st(r) === 'pending').length : 0
    if (v('leave') || v('claims')) {
      const n = pendLeave + pendClaims
      shape.hr.pendingApprovals = n
      hr.stats.push({ label: 'Leave & claims to approve', value: String(n), tone: n ? 'warn' : 'good' })
      hr.alerts += n
      if (!hr.headline) hr.headline = { label: 'To approve', value: String(n), tone: n ? 'bad' : 'good' }
    }
  }
  if (v('hiring')) {
    const jobs = cat('job').filter((r) => st(r) === 'open').length
    hr.stats.push({ label: 'Open jobs', value: String(jobs) })
    if (!hr.headline) hr.headline = { label: 'Open jobs', value: String(jobs) }
  }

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

  // Menu order: Dashboard, CRM, Marketing, ERP, HR, Finance, Robot.
  const all = [crm, mk, op, hr, fi, ro]
  for (const d of all) d.locked = d.links.length === 0
  return { districts: [hub, ...all], shape }
}
