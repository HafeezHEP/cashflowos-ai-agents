import Link from 'next/link'
import { getRecords, getFunnel, LEAD_STAGES, m, rm, type Rec } from '@/lib/records'
import { requireTab } from '@/lib/auth'
import { can } from '@/lib/perms'
import { toEditable } from '@/lib/record-fields'
import { todayMYT } from '@/lib/brief'
import { STAGE_LABEL, bookLink, isOpenLead, potential, stageOf, wonOn } from '@/lib/crm'
import { AddButton, RowActions } from '@/app/_components/RecordEditor'
import { BizTag } from '@/app/_components/BusinessSwitch'
import Empty from '@/app/_components/Empty'
import SampleTag from '@/app/_components/SampleTag'
import Stat from '@/app/_components/Stat'
import FunnelBar from '@/app/_components/FunnelBar'
import { MakeCustomerButton, MoveButtons } from './LeadButtons'
import '../crm/crm.css'

export const dynamic = 'force-dynamic'

// The Pipeline tab. Each lead is a `records` row with category='lead'; its `status`
// is the stage: new → contacted → appointment → closed → nurture (LEAD_STAGES).
// Two views: the Board (default, one column per stage) and a Table (?view=table).
// The Dashboard funnel and the 3D World count the same statuses via getFunnel().

/** Follow-up line: the action (meta.next) + when it's due. */
function nextStep(r: Rec): string {
  const action = m(r, 'next')
  return action === '—' ? 'No next step set' : String(action)
}

/** A follow-up date that has passed on a lead that's still open. */
const overdue = (r: Rec, today: string) => isOpenLead(r) && !!r.due_date && r.due_date < today

/** The "Book appointment" link for one lead. */
const bookFor = (r: Rec) =>
  bookLink({ with: r.title, email: r.meta?.email, phone: r.meta?.phone, lead: r.id, biz: r.meta?.business })

export default async function Pipeline({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const user = await requireTab('leads')
  const canEdit = can(user, 'leads', 'edit')
  const canBook = can(user, 'appointments', 'edit')
  const canMakeCustomer = canEdit && can(user, 'customers', 'edit')
  const view = (await searchParams).view === 'table' ? 'table' : 'board'
  const today = todayMYT()

  const rows = await getRecords()
  const leads = rows.filter(r => r.category === 'lead')

  // The four tiles.
  const open = leads.filter(isOpenLead)
  const openValue = open.reduce((s, r) => s + potential(r), 0)
  const won = leads.filter(r => stageOf(r) === 'closed')
  const wonThisMonth = won.filter(r => wonOn(r).slice(0, 7) === today.slice(0, 7))
  const conversion = leads.length ? Math.round((won.length / leads.length) * 100) : 0

  // Soonest follow-up first; leads with no date go last.
  const byFollowUp = (a: Rec, b: Rec) => (a.due_date || '9999').localeCompare(b.due_date || '9999')

  return (
    <>
      <div className="ph-row">
        <h1 className="ph">Pipeline</h1>
        {canEdit ? <AddButton tab="leads" /> : null}
      </div>
      <p className="cap">Every lead, stage by stage: new → contacted → appointment → closed → nurture.</p>

      <div className="grid">
        <Stat label="Open leads" value={open.length} />
        <Stat label="Potential value" value={rm(openValue)} />
        <Stat label="Won this month" value={`${wonThisMonth.length} · ${rm(wonThisMonth.reduce((s, r) => s + potential(r), 0))}`} />
        <Stat label="Conversion" value={`${conversion}%`} />
      </div>

      <FunnelBar funnel={getFunnel(rows)} />

      <div className="view-switch-row">
        <nav className="view-switch" aria-label="Pipeline view">
          <Link href="/leads" className={view === 'board' ? 'on' : ''} aria-current={view === 'board' ? 'page' : undefined}>Board</Link>
          <Link href="/leads?view=table" className={view === 'table' ? 'on' : ''} aria-current={view === 'table' ? 'page' : undefined}>Table</Link>
        </nav>
      </div>

      {leads.length === 0 ? (
        <Empty label="leads" />
      ) : view === 'board' ? (
        <div className="crm-board">
          {LEAD_STAGES.map((stage, i) => {
            const inCol = leads.filter(r => stageOf(r) === stage).sort(byFollowUp)
            const total = inCol.reduce((s, r) => s + potential(r), 0)
            const prev = i > 0 ? STAGE_LABEL[LEAD_STAGES[i - 1]] : undefined
            const next = i < LEAD_STAGES.length - 1 ? STAGE_LABEL[LEAD_STAGES[i + 1]] : undefined
            return (
              <section className={`crm-col crm-st-${stage}`} key={stage} aria-label={STAGE_LABEL[stage]}>
                <header className="crm-col-head">
                  <h3>{STAGE_LABEL[stage]} <span className="crm-count">{inCol.length}</span></h3>
                  <p>{rm(total)}</p>
                </header>
                {inCol.length === 0 ? (
                  <p className="crm-none">No leads here.</p>
                ) : (
                  inCol.map(r => (
                    <article className="kc crm-card" key={r.id}>
                      <div className="kc-top">
                        <p className="t">
                          <b>{r.title}</b> <BizTag biz={r.meta?.business} /> <SampleTag r={r} />
                        </p>
                        {canEdit ? <RowActions tab="leads" record={toEditable(r)} compact /> : null}
                      </div>
                      <p className="crm-pot">{rm(potential(r))}</p>
                      {r.meta?.source ? <p className="s">From {String(r.meta.source)}</p> : null}
                      <p className="s">Next: {nextStep(r)}</p>
                      {r.due_date ? (
                        <p className={`s crm-due${overdue(r, today) ? ' late' : ''}`}>
                          {overdue(r, today) ? 'Overdue · ' : 'Follow up '}{r.due_date}
                        </p>
                      ) : null}
                      <div className="crm-card-btns">
                        {canEdit ? <MoveButtons id={r.id} title={r.title} prev={prev} next={next} /> : null}
                        {canBook ? <Link className="btn sm ghost crm-mini" href={bookFor(r)}>Book appointment</Link> : null}
                        {stage === 'closed' && canMakeCustomer && !r.meta?.customer_id ? (
                          <MakeCustomerButton id={r.id} title={r.title} />
                        ) : null}
                        {r.meta?.customer_id ? (
                          <Link className="crm-link" href={`/customers/${r.meta.customer_id}`}>View customer →</Link>
                        ) : null}
                      </div>
                    </article>
                  ))
                )}
              </section>
            )
          })}
        </div>
      ) : (
        <table className="tbl">
          <thead>
            <tr>
              <th>Lead</th>
              <th>Stage</th>
              <th>Potential</th>
              <th>Source</th>
              <th>Next step</th>
              <th>Follow up</th>
              <th>Contact</th>
              {canEdit ? <th aria-label="Actions" /> : null}
            </tr>
          </thead>
          <tbody>
            {[...leads].sort(byFollowUp).map(r => (
              <tr key={r.id}>
                <td data-label="Lead">{r.title} <BizTag biz={r.meta?.business} /> <SampleTag r={r} /></td>
                <td data-label="Stage"><span className={`pill ${stageOf(r)}`}>{STAGE_LABEL[stageOf(r)]}</span></td>
                <td data-label="Potential">{rm(potential(r))}</td>
                <td data-label="Source">{m(r, 'source')}</td>
                <td data-label="Next step">{nextStep(r)}</td>
                <td data-label="Follow up">
                  {r.due_date ? <span className={overdue(r, today) ? 'crm-late' : ''}>{r.due_date}</span> : '—'}
                </td>
                <td data-label="Contact">{r.meta?.phone || r.meta?.email || '—'}</td>
                {canEdit ? (
                  <td data-label="" className="act"><RowActions tab="leads" record={toEditable(r)} /></td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  )
}
