import Link from 'next/link'
import { getRecords, type Rec } from '@/lib/records'
import { requireTab } from '@/lib/auth'
import { can } from '@/lib/perms'
import { toEditable, type FieldDef } from '@/lib/record-fields'
import { CANDIDATE_FIELDS, CANDIDATE_STAGES, ONBOARDING_ITEMS, dayLabel, nowMYT, pillFor } from '@/lib/hr'
import { deleteCandidate, hireCandidate, moveCandidate, saveCandidate } from '@/app/_actions/hr'
import { AddButton, RowActions } from '@/app/_components/RecordEditor'
import Stat from '@/app/_components/Stat'
import SampleTag from '@/app/_components/SampleTag'
import { BizTag } from '@/app/_components/BusinessSwitch'
import HrAct from '@/app/hr/HrAct'
import HrForm from '@/app/hr/HrForm'
import OnboardTick from './OnboardTick'
import '../hr/hr.css'

export const dynamic = 'force-dynamic'

// Hiring. Jobs: category='job' (title = role, status open | paused | closed, meta.openings…).
// Candidates: category='candidate' (status = pipeline stage, meta.job_id, due_date = next step).
// "Hire" creates a staff record on probation and starts the onboarding checklist.

const NEXT: Record<string, string> = { applied: 'screening', screening: 'interview', interview: 'offer' }
const JOB_ORDER = ['open', 'paused', 'closed']

export default async function Hiring() {
  const user = await requireTab('hiring')
  const canEdit = can(user, 'hiring', 'edit')
  const all = await getRecords()
  const today = nowMYT().date
  const jobs = all.filter(r => r.category === 'job')
    .sort((a, b) => JOB_ORDER.indexOf(a.status) - JOB_ORDER.indexOf(b.status) || a.title.localeCompare(b.title))
  const cands = all.filter(r => r.category === 'candidate')
  const jobIds = new Set(jobs.map(j => j.id))
  const orphans = cands.filter(c => !jobIds.has(Number(c.meta?.job_id)))

  const active = cands.filter(c => !['hired', 'rejected'].includes(c.status))
  const interviews = cands.filter(c => c.status === 'interview' && c.due_date && c.due_date >= today)
  const onboarding = cands.filter(c => c.status === 'hired' && c.meta?.onboarding && ONBOARDING_ITEMS.some(i => !c.meta.onboarding[i.key]))

  const jobPick: FieldDef = {
    key: 'meta.job_id', label: 'Job', type: 'select', required: true,
    options: jobs.map(j => String(j.id)), optionLabels: Object.fromEntries(jobs.map(j => [String(j.id), `${j.title}${j.status !== 'open' ? ` (${j.status})` : ''}`])),
  }
  const fields = [jobPick, ...CANDIDATE_FIELDS]
  const initialFor = (c: Rec): Record<string, string> => ({
    'meta.job_id': String(c.meta?.job_id ?? ''), title: c.title, status: c.status === 'hired' ? 'offer' : c.status,
    'meta.email': c.meta?.email ?? '', 'meta.phone': c.meta?.phone ?? '', 'meta.source': c.meta?.source ?? '',
    due_date: c.due_date ?? '', notes: c.notes ?? '',
  })

  const candCard = (c: Rec) => (
    <div className="hr-cand" key={c.id}>
      <p className="t">
        <span>{c.title} <SampleTag r={c} /></span>
        {canEdit ? <HrForm trigger="edit" label={`Edit ${c.title}`} title="Edit candidate" fields={fields} action={saveCandidate.bind(null, c.id)} initial={initialFor(c)} /> : null}
      </p>
      {c.meta?.email || c.meta?.phone ? <p className="s">{[c.meta?.email, c.meta?.phone].filter(Boolean).join(' · ')}</p> : null}
      {c.meta?.source ? <p className="s">Source: {c.meta.source}</p> : null}
      {c.due_date && c.status !== 'hired' && c.status !== 'rejected' ? (
        <p className={`s${c.due_date < today ? ' hr-late' : ''}`}>Next step: {dayLabel(c.due_date)}</p>
      ) : null}
      {c.notes ? <p className="s">{c.notes}</p> : null}
      {c.status === 'hired' ? <p className="s">Hired {c.meta?.hired_on ? dayLabel(c.meta.hired_on) : ''} · <Link href="/staff">in Staff</Link></p> : null}
      {canEdit && c.status !== 'hired' ? (
        <div className="hr-moves">
          {NEXT[c.status] ? <HrAct action={moveCandidate.bind(null, c.id, NEXT[c.status])} label={`→ ${NEXT[c.status]}`} busy="…" /> : null}
          {c.status === 'offer' || c.status === 'interview' ? (
            <HrAct kind="primary" action={hireCandidate.bind(null, c.id)} label="Hire" busy="…" showResult
              confirmText={`Hire ${c.title}? This adds them to Staff on probation from today and starts their onboarding checklist.`} />
          ) : null}
          {c.status === 'rejected'
            ? <HrAct action={moveCandidate.bind(null, c.id, 'applied')} label="Re-open" busy="…" />
            : <HrAct action={moveCandidate.bind(null, c.id, 'rejected')} label="Reject" busy="…" confirmText={`Mark ${c.title} as rejected?`} />}
          <HrAct action={deleteCandidate.bind(null, c.id)} label="Delete" busy="…" confirmText={`Delete ${c.title}? This can't be undone.`} />
        </div>
      ) : null}
    </div>
  )

  const board = (list: Rec[]) => (
    <div className="hr-board">
      {CANDIDATE_STAGES.map(stage => {
        const inStage = list.filter(c => c.status === stage)
        return (
          <div className="hr-col" key={stage}>
            <h4><span>{stage}</span><span>{inStage.length}</span></h4>
            {inStage.length ? inStage.map(candCard) : <p className="hr-muted" style={{ margin: 0 }}>—</p>}
          </div>
        )
      })}
    </div>
  )

  return (
    <>
      <div className="ph-row">
        <h1 className="ph">Hiring</h1>
        {canEdit ? (
          <div className="btnrow" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <AddButton tab="hiring" />
            {jobs.length ? <HrForm label="Add candidate" title="Add a candidate" fields={fields} action={saveCandidate.bind(null, null)}
              initial={{ 'meta.job_id': String((jobs.find(j => j.status === 'open') ?? jobs[0]).id), status: 'applied' }} /> : null}
          </div>
        ) : null}
      </div>
      <p className="cap">Your open roles and everyone applying for them. Move people along the pipeline; “Hire” adds them to Staff and starts their onboarding checklist.</p>

      <div className="grid">
        <Stat label="Open jobs" value={jobs.filter(j => j.status === 'open').length} />
        <Stat label="In the pipeline" value={active.length} />
        <Stat label="Interviews coming up" value={interviews.length} />
        <Stat label="Onboarding" value={onboarding.length} yes={onboarding.length > 0} />
      </div>

      {onboarding.length ? (
        <>
          <h2 className="hr-section">New hires — onboarding</h2>
          <div className="hr-cards">
            {onboarding.map(c => {
              const done = ONBOARDING_ITEMS.filter(i => c.meta.onboarding[i.key]).length
              return (
                <div className="hr-card" key={c.id}>
                  <h3>{c.title} <SampleTag r={c} /></h3>
                  <p>{jobs.find(j => j.id === Number(c.meta?.job_id))?.title ?? 'New hire'} · started {dayLabel(c.meta?.hired_on)}</p>
                  <div className="hr-progress" aria-label={`${done} of ${ONBOARDING_ITEMS.length} done`}>
                    <span style={{ width: `${Math.round((done / ONBOARDING_ITEMS.length) * 100)}%` }} />
                  </div>
                  <div className="hr-check">
                    {ONBOARDING_ITEMS.map(i => (
                      <OnboardTick key={i.key} id={c.id} item={i.key} label={i.label} done={!!c.meta.onboarding[i.key]} canEdit={canEdit} />
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        </>
      ) : null}

      {jobs.length === 0 ? (
        <div className="empty">No job openings yet.{canEdit ? ' Press “Add job opening” to post your first role.' : ''}</div>
      ) : jobs.map(j => {
        const list = cands.filter(c => Number(c.meta?.job_id) === j.id)
        const body = (
          <>
            <div className="hr-job-head">
              <h2>
                {j.title} <span className={`pill ${pillFor(j.status)}`}>{j.status}</span> <BizTag biz={j.meta?.business} /> <SampleTag r={j} />
              </h2>
              <span className="hr-muted">
                {[j.meta?.department, j.meta?.openings !== undefined && j.meta?.openings !== null ? `${j.meta.openings} opening${Number(j.meta.openings) === 1 ? '' : 's'}` : null, `${list.length} candidate${list.length === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}
                {canEdit ? <> <RowActions tab="hiring" record={toEditable(j)} compact /></> : null}
              </span>
            </div>
            {j.notes ? <p className="hr-sub" style={{ margin: '-4px 0 10px' }}>{j.notes}</p> : null}
            {board(list)}
          </>
        )
        return j.status === 'closed' ? (
          <details className="card" key={j.id}><summary className="hr-muted" style={{ cursor: 'pointer' }}>Closed: {j.title} ({list.length})</summary><div style={{ marginTop: 12 }}>{body}</div></details>
        ) : <div className="card" key={j.id}>{body}</div>
      })}

      {orphans.length ? (
        <div className="card">
          <div className="hr-job-head"><h2>No job linked</h2><span className="hr-muted">Edit a candidate to pick their job.</span></div>
          {board(orphans)}
        </div>
      ) : null}
    </>
  )
}
