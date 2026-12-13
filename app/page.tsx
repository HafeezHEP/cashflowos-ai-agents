import { getRecords, getFunnel, rm } from '@/lib/records'
import { supabase, supabaseConfigured } from '@/lib/supabase'
import FunnelBar from '@/app/_components/FunnelBar'
import { CashLine, SpendDonut } from '@/app/_components/Charts'
import { todayISO } from '@/lib/records'
import Stat from '@/app/_components/Stat'
import { requireUser, homeFor } from '@/lib/auth'
import { can } from '@/lib/perms'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import HeroWorld from '@/app/_components/world/HeroWorld'
import ViewSwitch from '@/app/_components/ViewSwitch'
import { isQuote } from '@/lib/invoices'

export const dynamic = 'force-dynamic'

// Count of proposals still waiting on a human YES — the 🙋 number. Guarded so an
// unconfigured/placeholder Supabase returns 0 instantly instead of hanging.
async function proposedCount(): Promise<number> {
  if (!supabaseConfigured) return 0
  const { count, error } = await supabase
    .from('agent_actions')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'proposed')
  if (error) return 0
  return count ?? 0
}

export default async function Dashboard() {
  const user = await requireUser()
  if (!can(user, 'dashboard', 'view')) redirect(homeFor(user))
  const [rows, waiting] = await Promise.all([getRecords(), proposedCount()])
  const funnel = getFunnel(rows)

  // ── The Money row ───────────────────────────────────────────────
  const sum = (cat: string, statuses?: string[]) =>
    rows
      .filter(r => r.category === cat && (!statuses || statuses.includes((r.status || '').toLowerCase())))
      .reduce((s, r) => s + Number(r.amount || 0), 0)

  const cashIn = sum('cash_in')
  const cashOut = sum('cash_out')
  const net = cashIn - cashOut
  // "Who owes me" = money-in that hasn't landed yet (waiting / overdue / unpaid).
  // Plus invoices sent from the Invoices & Quotes tab that aren't paid yet (quotes don't count).
  const owed =
    sum('cash_in', ['waiting', 'overdue', 'unpaid', 'pending']) +
    rows
      .filter(r => r.category === 'invoice' && !isQuote(r) && ['sent', 'overdue'].includes((r.status || '').toLowerCase()))
      .reduce((s, r) => s + Number(r.amount || 0), 0)

  // ── Charts: Cash In for the last 6 months, Cash Out by category ──
  const [ty, tm] = todayISO().split('-').map(Number)
  const months = Array.from({ length: 6 }, (_, k) => {
    const d = new Date(Date.UTC(ty, tm - 1 - (5 - k), 1))
    return { key: d.toISOString().slice(0, 7), label: d.toLocaleString('en-MY', { month: 'short', timeZone: 'UTC' }) }
  })
  const monthOf = (r: (typeof rows)[number]) => (r.due_date || r.created_at || '').slice(0, 7)
  const linePoints = months.map(mo => ({
    label: mo.label,
    value: rows.filter(r => r.category === 'cash_in' && monthOf(r) === mo.key).reduce((s, r) => s + Number(r.amount || 0), 0),
  }))
  const byCat = new Map<string, number>()
  for (const r of rows.filter(r => r.category === 'cash_out')) {
    const raw = String(r.meta?.category ?? '').trim()
    const k = raw ? raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase() : 'No category'
    byCat.set(k, (byCat.get(k) ?? 0) + Number(r.amount || 0))
  }
  const slices = [...byCat].map(([label, value]) => ({ label, value }))

  // ── Greeting in Malaysia time ───────────────────────────────────
  const now = new Date()
  const hour = Number(now.toLocaleString('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kuala_Lumpur' }))
  const hello = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const dateLabel = now.toLocaleDateString('en-MY', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kuala_Lumpur' })
  const canApprove = can(user, 'approvals', 'view')

  return (
    <>
      <div className="view-switch-row"><ViewSwitch current="classic" /></div>
      <HeroWorld>
        <p className="hero3d-date">{dateLabel}</p>
        <h1 className="hero3d-title">{hello}, {user.displayName || user.username}</h1>
        <div className="hero3d-chips">
          <span className="hero3d-chip"><small>Cash In</small>{rm(cashIn)}</span>
          <span className="hero3d-chip"><small>Cash Out</small>{rm(cashOut)}</span>
          {canApprove ? (
            <Link href="/approvals" className={`hero3d-chip${waiting > 0 ? ' yes' : ''}`}><small>Needs your YES</small>{waiting}</Link>
          ) : (
            <span className={`hero3d-chip${waiting > 0 ? ' yes' : ''}`}><small>Needs your YES</small>{waiting}</span>
          )}
        </div>
      </HeroWorld>

      {/* Row 1 — the funnel (whole-business river) */}
      <FunnelBar funnel={funnel} />

      {/* Row 2 — the money + the 🙋 count */}
      <p className="rowlabel">The Money</p>
      <div className="grid">
        <Stat label="Cash In" value={rm(cashIn)} />
        <Stat label="Cash Out" value={rm(cashOut)} />
        <Stat label="Net" value={rm(net)} />
        <Stat label="Who Owes Me" value={rm(owed)} />
        <Stat label="Needs your YES" value={waiting} yes={waiting > 0} href={can(user, 'approvals', 'view') ? '/approvals' : undefined} />
      </div>

      {/* Row 3 — charts */}
      <div className="chart-row">
        <section className="card">
          <div className="card-head"><h2>Cash In — last 6 months</h2></div>
          <CashLine points={linePoints} />
        </section>
        <section className="card">
          <div className="card-head"><h2>Where the money goes</h2></div>
          <SpendDonut slices={slices} />
        </section>
      </div>
    </>
  )
}
