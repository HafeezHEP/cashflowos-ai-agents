import Link from 'next/link'
import { getRecords, rm, type Rec } from '@/lib/records'
import { requireTab } from '@/lib/auth'
import { can } from '@/lib/perms'
import { todayMYT } from '@/lib/brief'
import { addDays, startOfWeek } from '@/lib/calendar'
import { STAGE_LABEL, bookLink, isOpenLead, potential, stageOf } from '@/lib/crm'
import { LEAD_STAGES } from '@/lib/records'
import {
  LICENCE_WARN_DAYS, TXN_LABEL, commissionOf, daysUntil, groupClients, holdingToInput, isHolding,
  isWaiting, lastMonths, monthName, totalAum, txnOf,
} from '@/lib/unit-trust'
import SampleTag from '@/app/_components/SampleTag'
import Stat from '@/app/_components/Stat'
import { getUtSettings } from './data'
import { CpdActions, CpdButton, CpdTargetForm, HoldingActions, LicenceActions, LicenceButton, MarkReceivedButton, SaleButton, type ClientOption } from './UtForms'
import '../crm/crm.css'
import './ut.css'

export const dynamic = 'force-dynamic'

// The Unit Trust tab: client portfolios, commission earned (flows into Cash In),
// licence & CPD, and unit trust prospects from the Pipeline.
// A record-keeping tool only: it never shows fund performance or gives advice.
// Reads every business and keeps only Unit Trust rows, so the page works whatever
// the top switcher shows.

const UT = 'unit_trust'

export default async function UnitTrust() {
  const user = await requireTab('unit-trust')
  const canEdit = can(user, 'unit-trust', 'edit')
  const canBook = can(user, 'appointments', 'edit')
  const canCustomers = can(user, 'customers', 'view')
  const canLeads = can(user, 'leads', 'view')
  const today = todayMYT()
  const year = today.slice(0, 4)
  const month = today.slice(0, 7)

  const [rows, settings] = await Promise.all([getRecords({ allBusinesses: true }), getUtSettings()])
  const holdings = rows.filter(isHolding)
  const clients = groupClients(holdings, today)
  const customers = rows.filter(r => r.category === 'customer')
  const customerById = new Map(customers.map(c => [c.id, c]))
  const cashById = new Map(rows.filter(r => r.category === 'cash_in').map(r => [r.id, r]))
  const licences = rows.filter(r => r.category === 'licence').sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999'))
  const cpd = rows.filter(r => r.category === 'cpd').sort((a, b) => (b.due_date || '').localeCompare(a.due_date || ''))
  const prospects = rows.filter(r => r.category === 'lead' && r.meta?.business === UT)

  // Picker for the sale form: Unit Trust customers first, then everyone else.
  // Without Customers rights, only Unit Trust customers' names are sent to the browser.
  const clientOptions: ClientOption[] = customers
    .filter(c => canCustomers || c.meta?.business === UT)
    .sort((a, b) => Number(b.meta?.business === UT) - Number(a.meta?.business === UT) || a.title.localeCompare(b.title))
    .map(c => ({ id: c.id, title: c.meta?.business === UT ? c.title : `${c.title} (other business)` }))
  const funds = [...new Set(holdings.map(h => String(h.meta?.fund ?? '').trim()).filter(Boolean))].sort()
  const defaults = { salesCharge: settings.defaultSalesCharge, share: settings.defaultShare }
  const saleProps = { clients: clientOptions, funds, defaults }

  // Tiles.
  const aum = totalAum(clients)
  const earnedIn = (prefix: string) => holdings.filter(h => (h.due_date || '').startsWith(prefix)).reduce((s, h) => s + commissionOf(h), 0)
  const in30 = addDays(today, 30)
  const reviewsDue = clients.filter(c => c.invested > 0 && c.nextReview && c.nextReview <= in30)

  // Commission by month (last 12) by transaction date.
  const months = lastMonths(today, 12).map(ym => {
    const hs = holdings.filter(h => (h.due_date || '').startsWith(ym) && commissionOf(h) > 0)
    return { ym, total: hs.reduce((s, h) => s + commissionOf(h), 0), count: hs.length }
  })
  // Commission still waiting in Cash In.
  const unpaid = holdings
    .map(h => ({ h, cash: h.meta?.cash_in_id ? cashById.get(Number(h.meta.cash_in_id)) : undefined }))
    .filter((x): x is { h: Rec; cash: Rec } => !!x.cash && isWaiting(x.cash.status))
    .sort((a, b) => (a.h.due_date || '').localeCompare(b.h.due_date || ''))

  // CPD this year.
  const cpdYear = cpd.filter(c => String(c.meta?.year ?? (c.due_date || '').slice(0, 4)) === year)
  const cpdPoints = cpdYear.reduce((s, c) => s + (Number(c.meta?.points) || 0), 0)
  const cpdPct = settings.cpdTarget > 0 ? Math.min(100, Math.round((cpdPoints / settings.cpdTarget) * 100)) : 100

  // Follow-ups due this week (Mon–Sun), or already late.
  const weekEnd = addDays(startOfWeek(today), 6)
  const dueThisWeek = (r: Rec) => isOpenLead(r) && !!r.due_date && r.due_date <= weekEnd

  return (
    <>
      <div className="ph-row">
        <h1 className="ph">Unit Trust</h1>
        {canEdit ? <SaleButton {...saleProps} label="Record a sale" /> : null}
      </div>
      <p className="cap">Your clients' unit trust records, commission, licence and CPD. Record-keeping only — no fund prices or advice here.</p>

      <div className="grid">
        <Stat label="Total invested (AUM)" value={rm(aum)} />
        <Stat label="Clients" value={clients.filter(c => c.invested > 0).length} />
        <Stat label="Commission this month" value={rm(earnedIn(month))} />
        <Stat label={`Commission ${year}`} value={rm(earnedIn(year))} />
        <Stat label="Reviews due in 30 days" value={reviewsDue.length} yes={reviewsDue.length > 0} />
      </div>

      {/* ── Clients & portfolios ── */}
      <div className="card">
        <div className="card-head"><h2>Clients &amp; portfolios</h2></div>
        {clients.length === 0 ? (
          <p className="cap" style={{ margin: 0 }}>No unit trust clients yet. Use <b>Record a sale</b> to add the first one.</p>
        ) : (
          <div className="ut-clients">
            {clients.map(c => {
              const cust = c.customerId ? customerById.get(c.customerId) : undefined
              const email = cust?.meta?.email ? String(cust.meta.email) : ''
              const soon = !!c.nextReview && c.nextReview <= in30
              return (
                <section className="ut-client" key={c.key}>
                  <header className="ut-client-head">
                    <div>
                      <h3>
                        {cust && canCustomers ? <Link className="crm-name" href={`/customers/${cust.id}`}>{c.name}</Link> : c.name}
                      </h3>
                      <p className="ut-facts">
                        <span>Invested <b>{rm(c.invested)}</b></span>
                        <span className={soon ? 'ut-late' : ''}>
                          Next review <b>{c.nextReview ?? 'not set'}</b>{c.reviewOverdue ? ' (missed)' : ''}
                        </span>
                      </p>
                    </div>
                    <div className="ut-client-btns">
                      {canEdit ? <SaleButton {...saleProps} small label="Record a sale/top-up" presetCustomerId={c.customerId} presetName={c.name} /> : null}
                      {canBook ? (
                        <Link className="btn sm ghost ut-mini" href={bookLink({ with: c.name, email, customer: c.customerId ?? undefined, biz: UT })}>Book review</Link>
                      ) : null}
                    </div>
                  </header>
                  <table className="tbl ut-tbl">
                    <thead>
                      <tr><th>Fund</th><th>Type</th><th>What</th><th>Amount</th><th>Date</th><th>Commission</th>{canEdit ? <th aria-label="Actions" /> : null}</tr>
                    </thead>
                    <tbody>
                      {c.holdings.map(h => (
                        <tr key={h.id} className={(h.status || '') === 'redeemed' ? 'ut-dim' : ''}>
                          <td data-label="Fund">{String(h.meta?.fund ?? '—')} <SampleTag r={h} /></td>
                          <td data-label="Type">{String(h.meta?.fund_type || '—')}</td>
                          <td data-label="What">
                            {TXN_LABEL[txnOf(h)]}{(h.status || '') === 'redeemed' ? <> <span className="pill">redeemed</span></> : null}
                          </td>
                          <td data-label="Amount">{txnOf(h) === 'redeem' ? '− ' : ''}{rm(Number(h.amount))}</td>
                          <td data-label="Date">{h.due_date ?? '—'}</td>
                          <td data-label="Commission">{commissionOf(h) > 0 ? rm(commissionOf(h)) : '—'}</td>
                          {canEdit ? <td data-label=""><HoldingActions {...saleProps} record={holdingToInput(h)} /></td> : null}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              )
            })}
          </div>
        )}
      </div>

      {/* ── Commission ── */}
      <div className="card">
        <div className="card-head"><h2>Commission</h2><Link className="crm-link" href="/cash-in">Open Cash In →</Link></div>
        <p className="cap">Worked out as amount × sales charge × your share, unless you typed it. Each one sits in Cash In as <b>waiting</b> until you mark it received.</p>
        <div className="ut-two">
          <table className="tbl">
            <thead><tr><th>Month</th><th>Sales</th><th>Commission</th></tr></thead>
            <tbody>
              {months.map(mo => (
                <tr key={mo.ym}>
                  <td data-label="Month">{monthName(mo.ym)}</td>
                  <td data-label="Sales">{mo.count}</td>
                  <td data-label="Commission">{mo.total > 0 ? rm(mo.total) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div>
            <h3 className="ut-sub">Not received yet {unpaid.length ? `· ${rm(unpaid.reduce((s, x) => s + Number(x.cash.amount || 0), 0))}` : ''}</h3>
            {unpaid.length === 0 ? (
              <p className="cap" style={{ margin: 0 }}>All commission is received. 🎉</p>
            ) : (
              <ul className="ut-list">
                {unpaid.map(({ h, cash }) => (
                  <li key={cash.id}>
                    <span>
                      <b>{h.title}</b> · {String(h.meta?.fund ?? '')} <SampleTag r={cash} />
                      <span className="crm-sub">Sale {h.due_date} · expected {cash.due_date ?? '—'}</span>
                    </span>
                    <span className="ut-end">
                      <b>{rm(Number(cash.amount))}</b>
                      {canEdit ? <MarkReceivedButton cashInId={cash.id} /> : null}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* ── Licence & CPD ── */}
      <div className="ut-two">
        <div className="card">
          <div className="card-head"><h2>Licence</h2>{canEdit ? <LicenceButton /> : null}</div>
          {licences.length === 0 ? (
            <p className="cap" style={{ margin: 0 }}>Add your licence and we'll remind you 60, 30 and 7 days before it expires.</p>
          ) : (
            <ul className="ut-list">
              {licences.map(l => {
                const left = l.due_date ? daysUntil(today, l.due_date) : null
                const red = left !== null && left < LICENCE_WARN_DAYS
                return (
                  <li key={l.id}>
                    <span>
                      <b>{l.title}</b> <SampleTag r={l} />
                      <span className="crm-sub">
                        {[l.meta?.body, l.meta?.number ? `No. ${l.meta.number}` : ''].filter(Boolean).join(' · ') || '—'} · <span className={`pill ${l.status}`}>{l.status}</span>
                      </span>
                    </span>
                    <span className="ut-end">
                      <span className={red ? 'ut-late' : ''}>
                        {l.due_date ?? '—'}
                        <span className="crm-sub">{left === null ? '' : left < 0 ? `expired ${-left} days ago` : `${left} days left`}</span>
                      </span>
                      {canEdit ? (
                        <LicenceActions record={{
                          id: l.id, title: l.title, number: String(l.meta?.number ?? ''), body: String(l.meta?.body ?? ''),
                          expiry: l.due_date ?? '', status: l.status || 'active', notes: l.notes ?? '',
                        }} />
                      ) : null}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <div className="card">
          <div className="card-head"><h2>CPD {year}</h2>{canEdit ? <CpdButton /> : null}</div>
          <p className="ut-cpd-num"><b>{cpdPoints}</b> of {settings.cpdTarget} points</p>
          <div className="ut-bar" role="progressbar" aria-valuenow={cpdPct} aria-valuemin={0} aria-valuemax={100} aria-label="CPD points this year">
            <span style={{ width: `${cpdPct}%` }} />
          </div>
          {user.isAdmin ? <CpdTargetForm target={settings.cpdTarget} /> : null}
          {cpd.length === 0 ? (
            <p className="cap" style={{ margin: 0 }}>No CPD logged yet.</p>
          ) : (
            <ul className="ut-list">
              {cpd.slice(0, 12).map(c => (
                <li key={c.id}>
                  <span>
                    <b>{c.title}</b> <SampleTag r={c} />
                    <span className="crm-sub">{c.due_date ?? '—'}{c.meta?.provider ? ` · ${c.meta.provider}` : ''}</span>
                  </span>
                  <span className="ut-end">
                    <b>{Number(c.meta?.points) || 0} pts</b>
                    {canEdit ? (
                      <CpdActions record={{
                        id: c.id, title: c.title, date: c.due_date ?? '', points: Number(c.meta?.points) || 0,
                        provider: String(c.meta?.provider ?? ''), notes: c.notes ?? '',
                      }} />
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* ── Prospects (read-only, from the Pipeline) ── */}
      {canLeads ? (
        <div className="card">
          <div className="card-head"><h2>Prospects</h2><Link className="crm-link" href="/leads">Open Pipeline →</Link></div>
          <p className="cap">Unit trust leads from the Pipeline. Follow-ups due this week are highlighted.</p>
          {prospects.length === 0 ? (
            <p className="cap" style={{ margin: 0 }}>No unit trust leads yet. Add them in the Pipeline with business “Unit Trust”.</p>
          ) : (
            <div className="crm-board">
              {LEAD_STAGES.map(stage => {
                const inCol = prospects.filter(r => stageOf(r) === stage).sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999'))
                return (
                  <section className={`crm-col crm-st-${stage}`} key={stage} aria-label={STAGE_LABEL[stage]}>
                    <header className="crm-col-head">
                      <h3>{STAGE_LABEL[stage]} <span className="crm-count">{inCol.length}</span></h3>
                      <p>{rm(inCol.reduce((s, r) => s + potential(r), 0))}</p>
                    </header>
                    {inCol.length === 0 ? <p className="crm-none">None.</p> : inCol.map(r => (
                      <article className={`kc crm-card${dueThisWeek(r) ? ' ut-due' : ''}`} key={r.id}>
                        <p className="t"><b>{r.title}</b> <SampleTag r={r} /></p>
                        {r.meta?.next ? <p className="s">Next: {String(r.meta.next)}</p> : null}
                        {r.due_date ? (
                          <p className={`s crm-due${isOpenLead(r) && r.due_date < today ? ' late' : ''}`}>
                            {isOpenLead(r) && r.due_date < today ? 'Overdue · ' : dueThisWeek(r) ? 'This week · ' : 'Follow up '}{r.due_date}
                          </p>
                        ) : null}
                      </article>
                    ))}
                  </section>
                )
              })}
            </div>
          )}
        </div>
      ) : null}
    </>
  )
}
