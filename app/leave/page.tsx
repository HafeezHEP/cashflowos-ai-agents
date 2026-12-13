import Link from 'next/link'
import { getRecords, type Rec } from '@/lib/records'
import { requireTab } from '@/lib/auth'
import { can } from '@/lib/perms'
import type { FieldDef } from '@/lib/record-fields'
import {
  LEAVE_FIELDS, LEAVE_STATUSES, LEAVE_TYPES, addDays, annualLeft, dayLabel, daysLeft, entitlement, leaveCovers, mondayOf, nowMYT, pillFor, rangeLabel, usedDays,
} from '@/lib/hr'
import { syncLeaveStatus } from '@/app/hr/data'
import { addLeaveFor, decideLeave, deleteLeave } from '@/app/_actions/hr'
import Stat from '@/app/_components/Stat'
import SampleTag from '@/app/_components/SampleTag'
import HrAct from '@/app/hr/HrAct'
import HrForm from '@/app/hr/HrForm'
import '../hr/hr.css'

export const dynamic = 'force-dynamic'

// Leave. category='leave': title = staff name, due_date = first day, meta.end_date,
// meta.type, meta.days (Mon–Fri, worked out on the server; 0.5 = half day),
// status pending | approved | rejected | cancelled, notes = reason.
// Staff apply from My HR; anyone with edit rights here approves or rejects.

type Search = { status?: string; type?: string; staff?: string }

export default async function Leave({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await requireTab('leave')
  const canEdit = can(user, 'leave', 'edit')
  await syncLeaveStatus()
  const all = await getRecords()
  const staff = all.filter(r => r.category === 'staff').sort((a, b) => a.title.localeCompare(b.title))
  const current = staff.filter(s => s.status !== 'resigned')
  const leaves = all.filter(r => r.category === 'leave').sort((a, b) => (b.due_date ?? '').localeCompare(a.due_date ?? ''))
  const today = nowMYT().date
  const year = today.slice(0, 4)
  const names = new Map(staff.map(s => [s.id, s.title]))
  const nameOf = (l: Rec) => names.get(Number(l.meta?.staff_id)) ?? l.title

  const pending = leaves.filter(l => l.status === 'pending').sort((a, b) => (a.due_date ?? '').localeCompare(b.due_date ?? ''))
  const offToday = leaves.filter(l => leaveCovers(l, today))
  const mon = mondayOf(today)
  const weeks = [0, 7].map(off => Array.from({ length: 5 }, (_, i) => addDays(mon, off + i)))
  const offThisWeek = new Set(leaves.filter(l => weeks[0].some(d => leaveCovers(l, d))).map(l => l.meta?.staff_id)).size

  // History filters (plain links, so they work without JavaScript).
  const q = await searchParams
  const fStatus = (LEAVE_STATUSES as readonly string[]).includes(q.status ?? '') ? q.status! : ''
  const fType = (LEAVE_TYPES as readonly string[]).includes(q.type ?? '') ? q.type! : ''
  const fStaff = Number(q.staff) || 0
  const history = leaves.filter(l =>
    (!fStatus || l.status === fStatus) && (!fType || l.meta?.type === fType) && (!fStaff || Number(l.meta?.staff_id) === fStaff))
  const link = (patch: Partial<Search>) => {
    const p = new URLSearchParams()
    const merged = { status: fStatus, type: fType, staff: fStaff ? String(fStaff) : '', ...patch }
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v)
    const s = p.toString()
    return `/leave${s ? `?${s}` : ''}#history`
  }

  const addFields: FieldDef[] = [
    { key: 'meta.staff_id', label: 'Staff', type: 'select', required: true, options: current.map(s => String(s.id)), optionLabels: Object.fromEntries(current.map(s => [String(s.id), s.title])) },
    { key: 'status', label: 'Status', type: 'select', required: true, options: ['approved', 'pending'], optionLabels: { approved: 'Approved', pending: 'Pending (decide later)' } },
    ...LEAVE_FIELDS,
  ]

  return (
    <>
      <div className="ph-row">
        <h1 className="ph">Leave</h1>
        {canEdit && current.length ? <HrForm label="Add leave" title="Add leave for a staff member" fields={addFields} action={addLeaveFor} submitLabel="Add leave" /> : null}
      </div>
      <p className="cap">Leave requests from your team. Staff apply from <Link href="/me">My HR</Link>; working days count Monday to Friday (public holidays are not skipped).</p>

      <div className="grid">
        <Stat label="Waiting for you" value={pending.length} yes={pending.length > 0} />
        <Stat label="Off today" value={offToday.length} />
        <Stat label="Off this week" value={offThisWeek} />
      </div>

      <h2 className="hr-section">Waiting for you</h2>
      {pending.length === 0 ? (
        <p className="hr-none" style={{ marginBottom: 18 }}>No requests waiting. 🎉</p>
      ) : (
        <div className="hr-cards">
          {pending.map(l => {
            const s = staff.find(x => x.id === Number(l.meta?.staff_id))
            const type = String(l.meta?.type ?? '')
            const left = s ? daysLeft(s, leaves, type, (l.due_date ?? today).slice(0, 4)) : null
            return (
              <div className="hr-card" key={l.id}>
                <h3>{nameOf(l)} <span className="pill pending">{type}</span> <SampleTag r={l} /></h3>
                <p><b>{rangeLabel(l.due_date, l.meta?.end_date)}</b> · {l.meta?.days} day{Number(l.meta?.days) === 1 ? '' : 's'}{l.meta?.half_day ? ' (half day)' : ''}</p>
                {l.notes ? <p>“{l.notes}”</p> : null}
                {left !== null ? <p className="hr-muted">{type} left this year before this: {left} day{left === 1 ? '' : 's'}{left < Number(l.meta?.days) ? ' — not enough!' : ''}</p> : null}
                {canEdit ? (
                  <div className="btnrow">
                    <HrAct kind="primary" action={decideLeave.bind(null, l.id, 'approved')} label="✅ Approve" />
                    <HrAct action={decideLeave.bind(null, l.id, 'rejected')} label="❌ Reject" confirmText={`Reject ${nameOf(l)}'s ${type.toLowerCase()} leave?`} />
                  </div>
                ) : <p className="hr-muted">Someone with edit rights on Leave can approve this.</p>}
              </div>
            )
          })}
        </div>
      )}

      <h2 className="hr-section">Who&apos;s off</h2>
      {weeks.map((days, wi) => (
        <div key={wi} style={{ marginBottom: 14 }}>
          <p className="hr-sub" style={{ margin: '0 0 8px' }}>{wi === 0 ? 'This week' : 'Next week'}</p>
          <div className="hr-week">
            {days.map(d => {
              const off = leaves.filter(l => leaveCovers(l, d))
              return (
                <div key={d} className={`hr-day${d === today ? ' today' : ''}`}>
                  <h4>{dayLabel(d)}</h4>
                  {off.length ? off.map(l => (
                    <span key={l.id} className="hr-person off">{nameOf(l)} <small>{l.meta?.type}{l.meta?.half_day ? ' ½' : ''}</small></span>
                  )) : <span className="hr-muted">Everyone in</span>}
                </div>
              )
            })}
          </div>
        </div>
      ))}

      <h2 className="hr-section">Leave balances · {year}</h2>
      <p className="hr-sub">Entitlements come from each staff record (default 14 annual, 14 medical). Annual “left” is the staff record’s leave-left number, which goes down when leave is approved. Only approved leave counts as used.</p>
      {current.length === 0 ? (
        <div className="empty">No staff yet — add them in <Link href="/staff">Staff</Link>.</div>
      ) : (
        <table className="tbl">
          <thead>
            <tr>
              <th>Staff</th>
              <th>Annual (left / of)</th>
              <th>Medical (left / of)</th>
              <th>Other leave used</th>
              <th>Pending</th>
            </tr>
          </thead>
          <tbody>
            {current.map(s => {
              const aEnt = entitlement(s, 'Annual') ?? 0
              const mEnt = entitlement(s, 'Medical') ?? 0
              const aUsed = usedDays(leaves, s.id, 'Annual', year)
              const aLeft = annualLeft(s, leaves, year)
              const mUsed = usedDays(leaves, s.id, 'Medical', year)
              const other = LEAVE_TYPES.filter(t => t !== 'Annual' && t !== 'Medical').reduce((n, t) => n + usedDays(leaves, s.id, t, year), 0)
              const pend = leaves.filter(l => l.status === 'pending' && Number(l.meta?.staff_id) === s.id).reduce((n, l) => n + Number(l.meta?.days || 0), 0)
              return (
                <tr key={s.id}>
                  <td data-label="Staff"><Link href={link({ staff: String(s.id) })}>{s.title}</Link> <SampleTag r={s} /></td>
                  <td data-label="Annual"><b className={aLeft < 0 ? 'hr-late' : ''}>{aLeft}</b> / {aEnt} <span className="hr-muted">({aUsed} used)</span></td>
                  <td data-label="Medical"><b className={mEnt - mUsed < 0 ? 'hr-late' : ''}>{mEnt - mUsed}</b> / {mEnt} <span className="hr-muted">({mUsed} used)</span></td>
                  <td data-label="Other used">{other || '—'}</td>
                  <td data-label="Pending">{pend ? `${pend} day${pend === 1 ? '' : 's'}` : '—'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}

      <h2 className="hr-section" id="history">All leave</h2>
      <div className="hr-filters">
        <Link href={link({ status: '' })} className={`chip${!fStatus ? ' edit' : ''}`}>All statuses</Link>
        {LEAVE_STATUSES.map(s => <Link key={s} href={link({ status: s })} className={`chip${fStatus === s ? ' edit' : ''}`}>{s}</Link>)}
      </div>
      <div className="hr-filters">
        <Link href={link({ type: '' })} className={`chip${!fType ? ' edit' : ''}`}>All types</Link>
        {LEAVE_TYPES.map(t => <Link key={t} href={link({ type: t })} className={`chip${fType === t ? ' edit' : ''}`}>{t}</Link>)}
        {fStaff ? <Link href={link({ staff: '' })} className="chip gold">{names.get(fStaff) ?? 'Staff'} ✕</Link> : null}
      </div>
      {history.length === 0 ? (
        <div className="empty">No leave matches these filters.</div>
      ) : (
        <table className="tbl">
          <thead>
            <tr>
              <th>Staff</th>
              <th>Type</th>
              <th>Dates</th>
              <th>Days</th>
              <th>Status</th>
              <th>Reason</th>
              {canEdit ? <th aria-label="Actions" /> : null}
            </tr>
          </thead>
          <tbody>
            {history.map(l => (
              <tr key={l.id}>
                <td data-label="Staff">{nameOf(l)} <SampleTag r={l} /></td>
                <td data-label="Type">{l.meta?.type ?? '—'}</td>
                <td data-label="Dates">{rangeLabel(l.due_date, l.meta?.end_date)}</td>
                <td data-label="Days">{l.meta?.days ?? '—'}{l.meta?.half_day ? ' (½)' : ''}</td>
                <td data-label="Status"><span className={`pill ${pillFor(l.status)}`}>{l.status}</span></td>
                <td data-label="Reason">{l.notes || '—'}{l.meta?.decided_by ? <div className="hr-muted">by {l.meta.decided_by}</div> : null}</td>
                {canEdit ? (
                  <td data-label="" className="act">
                    <span className="row-actions">
                      {l.status === 'pending' ? <HrAct kind="primary" action={decideLeave.bind(null, l.id, 'approved')} label="Approve" /> : null}
                      {l.status === 'approved' ? (
                        <HrAct action={decideLeave.bind(null, l.id, 'cancelled')} label="Cancel"
                          confirmText={`Cancel ${nameOf(l)}'s approved leave? Their balance goes back up.`} />
                      ) : null}
                      <HrAct kind="ghost" action={deleteLeave.bind(null, l.id)} label="Delete" confirmText="Delete this leave record? This can't be undone." />
                    </span>
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  )
}
