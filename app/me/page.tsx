import { redirect } from 'next/navigation'
import { requireUser } from '@/lib/auth'
import { rm } from '@/lib/records'
import { monthLabel } from '@/lib/payroll'
import {
  CLAIM_FIELDS, LEAVE_FIELDS, dayLabel, daysLeft, entitlement, leaveCovers, nowMYT, pillFor, rangeLabel,
} from '@/lib/hr'
import { getHrSettings, myStaff, receiptUrls, rowsOf } from '@/app/hr/data'
import { applyLeave, cancelMyClaim, cancelMyLeave, clockIn, clockOut, submitClaim } from '@/app/_actions/hr'
import Stat from '@/app/_components/Stat'
import HrAct from '@/app/hr/HrAct'
import HrForm from '@/app/hr/HrForm'
import '../hr/hr.css'

export const dynamic = 'force-dynamic'

// My HR — every signed-in staff member's own page (not in the permission list).
// The login is linked to a staff record by meta.username (fallback: staff name =
// display name). Everything here shows and changes ONLY that person's own records.

export default async function Me() {
  const user = await requireUser()
  if (user.portalCustomerId) redirect('/portal') // customer logins never see staff pages
  const staff = await myStaff(user)
  const { date: today, time } = nowMYT()

  if (!staff) {
    return (
      <>
        <h1 className="ph">My HR</h1>
        <p className="cap">Hi {user.displayName}! This is where you clock in, apply for leave and claim expenses.</p>
        <div className="banner info">
          Your login isn&apos;t linked to a staff record yet. Ask your admin to link your login to your staff record (Staff → App login).
          {' '}Your login name is <b>{user.username}</b>.
        </div>
      </>
    )
  }

  const [att, leaves, claims, settings] = await Promise.all([rowsOf('attendance'), rowsOf('leave'), rowsOf('claim'), getHrSettings()])
  const mine = <T extends { meta: Record<string, any> }>(rows: T[]) => rows.filter(r => Number(r.meta?.staff_id) === staff.id)
  const myAtt = mine(att)
  const myLeave = mine(leaves).sort((a, b) => (b.due_date ?? '').localeCompare(a.due_date ?? ''))
  const myClaims = mine(claims).sort((a, b) => (b.due_date ?? '').localeCompare(a.due_date ?? '') || b.id - a.id)
  const urls = await receiptUrls(myClaims)

  const entry = myAtt.find(a => a.due_date === today)
  const offToday = myLeave.find(l => leaveCovers(l, today))
  const month = today.slice(0, 7)
  const monthAtt = myAtt.filter(a => (a.due_date ?? '').startsWith(month)).sort((a, b) => (b.due_date ?? '').localeCompare(a.due_date ?? ''))
  const present = monthAtt.filter(a => a.status !== 'absent')
  const hours = Math.round(present.reduce((h, a) => h + Number(a.meta?.hours || 0), 0) * 10) / 10

  const year = today.slice(0, 4)
  const bal = (type: string) => {
    const ent = entitlement(staff, type) ?? 0
    return { ent, left: daysLeft(staff, leaves, type, year) ?? ent }
  }
  const annual = bal('Annual')
  const medical = bal('Medical')
  const pendingDays = myLeave.filter(l => l.status === 'pending').reduce((n, l) => n + Number(l.meta?.days || 0), 0)

  const state = !entry
    ? offToday ? `You're on ${String(offToday.meta?.type ?? '').toLowerCase()} leave today. Enjoy!` : `Not clocked in yet · work starts ${settings.start_time}`
    : entry.status === 'absent' ? 'Marked absent today. Clock in if you are here.'
    : entry.status === 'in' ? `Clocked in at ${entry.meta?.in}${entry.meta?.late ? ` · ${entry.meta.late_min} min late` : ' · on time'}`
    : `Done for today: ${entry.meta?.in}–${entry.meta?.out} · ${entry.meta?.hours} hours`

  return (
    <>
      <h1 className="ph">My HR</h1>
      <p className="cap">Hi {staff.title.split(' ')[0]}! Clock in, apply for leave and claim expenses here.</p>

      <div className="hr-me-hero">
        <p className="hr-today">{dayLabel(today)}</p>
        <p className="hr-clock">{time}</p>
        {!entry || entry.status === 'absent' ? (
          <HrAct kind="primary" size="md" className="hr-big-btn" action={clockIn} label="🟢 Clock in" busy="Clocking in…" showResult />
        ) : entry.status === 'in' ? (
          <HrAct kind="primary" size="md" className="hr-big-btn out" action={clockOut} label="🔴 Clock out" busy="Clocking out…" showResult
            confirmText="Clock out now? You can only clock out once a day." />
        ) : null}
        <p className="hr-state">{state}</p>
      </div>

      <div className="hr-me-actions">
        <HrForm label="Apply for leave" kind="ghost" title="Apply for leave" fields={LEAVE_FIELDS} action={applyLeave} showResult
          initial={{ due_date: today }} submitLabel="Send request" note="Working days are counted Monday to Friday." />
        <HrForm label="Submit a claim" kind="ghost" title="Submit an expense claim" fields={CLAIM_FIELDS} action={submitClaim} showResult receipt
          initial={{ due_date: today }} submitLabel="Send claim" note="Snap a photo of the receipt — it's stored privately." />
      </div>

      <h2 className="hr-section">My leave · {year}</h2>
      <div className="hr-bal">
        <Stat label="Annual left" value={`${annual.left} / ${annual.ent}`} />
        <Stat label="Medical left" value={`${medical.left} / ${medical.ent}`} />
        <Stat label="Pending" value={pendingDays ? `${pendingDays} day${pendingDays === 1 ? '' : 's'}` : '—'} />
      </div>
      {myLeave.length === 0 ? <p className="hr-none">No leave requests yet.</p> : (
        <table className="tbl">
          <thead><tr><th>Type</th><th>Dates</th><th>Days</th><th>Status</th><th aria-label="Actions" /></tr></thead>
          <tbody>
            {myLeave.slice(0, 20).map(l => (
              <tr key={l.id}>
                <td data-label="Type">{l.meta?.type}</td>
                <td data-label="Dates">{rangeLabel(l.due_date, l.meta?.end_date)}</td>
                <td data-label="Days">{l.meta?.days}{l.meta?.half_day ? ' (½)' : ''}</td>
                <td data-label="Status"><span className={`pill ${pillFor(l.status)}`}>{l.status}</span></td>
                <td data-label="" className="act">
                  {l.status === 'pending' ? <HrAct action={cancelMyLeave.bind(null, l.id)} label="Cancel" confirmText="Cancel this leave request?" /> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2 className="hr-section">My attendance · {monthLabel(month)}</h2>
      <div className="hr-bal">
        <Stat label="Days present" value={present.length} />
        <Stat label="Late" value={present.filter(a => a.meta?.late).length} />
        <Stat label="Hours" value={hours} />
      </div>
      {monthAtt.length === 0 ? <p className="hr-none">Nothing yet this month.</p> : (
        <table className="tbl">
          <thead><tr><th>Date</th><th>In</th><th>Out</th><th>Hours</th></tr></thead>
          <tbody>
            {monthAtt.map(a => (
              <tr key={a.id}>
                <td data-label="Date">{dayLabel(a.due_date)}</td>
                <td data-label="In">{a.status === 'absent' ? <span className="hr-late">absent</span> : a.meta?.in ?? '—'}{a.meta?.late ? <span className="hr-late"> · late</span> : null}</td>
                <td data-label="Out">{a.meta?.out ?? '—'}</td>
                <td data-label="Hours">{a.meta?.hours ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2 className="hr-section">My claims</h2>
      {myClaims.length === 0 ? <p className="hr-none">No claims yet.</p> : (
        <table className="tbl">
          <thead><tr><th>What</th><th>Date</th><th>Amount</th><th>Receipt</th><th>Status</th><th aria-label="Actions" /></tr></thead>
          <tbody>
            {myClaims.slice(0, 30).map(c => (
              <tr key={c.id}>
                <td data-label="What">{c.title} <span className="hr-muted">({c.meta?.claim_type})</span></td>
                <td data-label="Date">{dayLabel(c.due_date)}</td>
                <td data-label="Amount">{rm(c.amount)}</td>
                <td data-label="Receipt">{urls[c.id] ? <a className="hr-receipt" href={urls[c.id]} target="_blank" rel="noopener noreferrer">📎 View</a> : '—'}</td>
                <td data-label="Status"><span className={`pill ${pillFor(c.status)}`}>{c.status}</span></td>
                <td data-label="" className="act">
                  {c.status === 'pending' ? <HrAct action={cancelMyClaim.bind(null, c.id)} label="Withdraw" confirmText="Withdraw this claim?" /> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  )
}
