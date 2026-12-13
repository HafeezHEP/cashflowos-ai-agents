import Link from 'next/link'
import { getRecords, type Rec } from '@/lib/records'
import { requireTab } from '@/lib/auth'
import { can } from '@/lib/perms'
import type { FieldDef } from '@/lib/record-fields'
import { monthLabel } from '@/lib/payroll'
import { ATTENDANCE_FIELDS, HR_SETTINGS_FIELDS, dayLabel, leaveCovers, nowMYT, pillFor } from '@/lib/hr'
import { getHrSettings, syncLeaveStatus } from '@/app/hr/data'
import { deleteAttendance, markAbsent, saveAttendance, saveHrSettings } from '@/app/_actions/hr'
import Stat from '@/app/_components/Stat'
import SampleTag from '@/app/_components/SampleTag'
import HrAct from '@/app/hr/HrAct'
import HrForm from '@/app/hr/HrForm'
import '../hr/hr.css'

export const dynamic = 'force-dynamic'

// Attendance. category='attendance': one row per person per day (due_date, MYT).
// meta.in / meta.out 'HH:MM', meta.hours, meta.late + meta.late_min; status in | done | absent.
// Staff clock in/out from My HR; managers with edit rights fix entries here.

export default async function Attendance({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const user = await requireTab('attendance')
  const canEdit = can(user, 'attendance', 'edit')
  await syncLeaveStatus()
  const [all, settings] = await Promise.all([getRecords(), getHrSettings()])
  const today = nowMYT().date
  const staff = all.filter(r => r.category === 'staff' && r.status !== 'resigned').sort((a, b) => a.title.localeCompare(b.title))
  const att = all.filter(r => r.category === 'attendance')
  const leaves = all.filter(r => r.category === 'leave')
  const sid = (r: Rec) => Number(r.meta?.staff_id)

  // ---- today board ----
  const todayRows = new Map(att.filter(a => a.due_date === today).map(a => [sid(a), a]))
  const offToday = new Set(leaves.filter(l => leaveCovers(l, today)).map(sid))
  const onTime = staff.filter(s => { const a = todayRows.get(s.id); return a && a.status !== 'absent' && !a.meta?.late })
  const late = staff.filter(s => { const a = todayRows.get(s.id); return a && a.status !== 'absent' && a.meta?.late })
  const absent = staff.filter(s => todayRows.get(s.id)?.status === 'absent')
  const onLeave = staff.filter(s => !todayRows.has(s.id) && offToday.has(s.id))
  const notIn = staff.filter(s => !todayRows.has(s.id) && !offToday.has(s.id))

  // ---- month ----
  const thisMonth = today.slice(0, 7)
  const asked = (await searchParams).month
  const month = asked && /^\d{4}-(0[1-9]|1[0-2])$/.test(asked) ? asked : thisMonth
  const months = [...new Set([thisMonth, ...att.map(a => (a.due_date ?? '').slice(0, 7))].filter(Boolean))].sort().reverse().slice(0, 12)
  const inMonth = att.filter(a => (a.due_date ?? '').startsWith(month))
    .sort((a, b) => (b.due_date ?? '').localeCompare(a.due_date ?? '') || a.title.localeCompare(b.title))
  const perPerson = staff.map(s => {
    const mine = inMonth.filter(a => sid(a) === s.id)
    const present = mine.filter(a => a.status !== 'absent')
    return {
      s,
      present: present.length,
      late: present.filter(a => a.meta?.late).length,
      absent: mine.filter(a => a.status === 'absent').length,
      hours: Math.round(present.reduce((h, a) => h + Number(a.meta?.hours || 0), 0) * 10) / 10,
    }
  })

  const staffPick: FieldDef = {
    key: 'meta.staff_id', label: 'Staff', type: 'select', required: true,
    options: staff.map(s => String(s.id)), optionLabels: Object.fromEntries(staff.map(s => [String(s.id), s.title])),
  }
  const fields = [staffPick, ...ATTENDANCE_FIELDS]
  const initialFor = (a: Rec): Record<string, string> => ({
    'meta.staff_id': String(a.meta?.staff_id ?? ''), due_date: a.due_date ?? '', status: a.status,
    'meta.in': a.meta?.in ?? '', 'meta.out': a.meta?.out ?? '', notes: a.notes ?? '',
  })

  const person = (s: Rec, cls: string, extra?: string) => (
    <span key={s.id} className={`hr-person ${cls}`}>{s.title}{extra ? <small>{extra}</small> : null}</span>
  )

  return (
    <>
      <div className="ph-row">
        <h1 className="ph">Attendance</h1>
        {canEdit && staff.length ? (
          <HrForm label="Add entry" title="Add an attendance entry" fields={fields} action={saveAttendance.bind(null, null)}
            initial={{ due_date: today, status: 'done', 'meta.staff_id': String(staff[0].id) }} />
        ) : null}
      </div>
      <p className="cap">Who&apos;s in today, who was late, and hours worked. Staff clock in and out from <Link href="/me">My HR</Link> on their phone.</p>

      <div className="grid">
        <Stat label="In today" value={onTime.length + late.length} />
        <Stat label="Late today" value={late.length} yes={late.length > 0} />
        <Stat label="Not in yet" value={notIn.length} />
        <Stat label="On leave" value={onLeave.length} />
      </div>

      <div className="card">
        <div className="card-head"><h2>Today · {dayLabel(today)}</h2><span className="hr-muted">Work starts {settings.start_time} · {settings.grace_min} min grace</span></div>
        <div className="hr-check" style={{ gap: 12 }}>
          <div><p className="hr-sub" style={{ margin: '0 0 6px' }}>On time</p>
            <div className="hr-people">{onTime.length ? onTime.map(s => person(s, 'in', todayRows.get(s.id)?.meta?.in)) : <span className="hr-none">—</span>}</div></div>
          <div><p className="hr-sub" style={{ margin: '0 0 6px' }}>Late</p>
            <div className="hr-people">{late.length ? late.map(s => person(s, 'late', `${todayRows.get(s.id)?.meta?.in} · ${todayRows.get(s.id)?.meta?.late_min} min`)) : <span className="hr-none">Nobody — nice.</span>}</div></div>
          <div><p className="hr-sub" style={{ margin: '0 0 6px' }}>Not in yet</p>
            <div className="hr-people">
              {notIn.length ? notIn.map(s => (
                <span key={s.id} className="hr-person">
                  {s.title}
                  {canEdit ? <HrAct action={markAbsent.bind(null, s.id)} label="Absent" busy="…" confirmText={`Mark ${s.title} absent today?`} className="hr-tiny" /> : null}
                </span>
              )) : <span className="hr-none">Everyone is accounted for.</span>}
            </div></div>
          {onLeave.length || absent.length ? (
            <div><p className="hr-sub" style={{ margin: '0 0 6px' }}>On leave / absent</p>
              <div className="hr-people">{onLeave.map(s => person(s, 'off', 'leave'))}{absent.map(s => person(s, 'late', 'absent'))}</div></div>
          ) : null}
        </div>
      </div>

      {user.isAdmin ? (
        <div className="card form-card">
          <div className="card-head">
            <h2>Work start time</h2>
            <HrForm label="Change" kind="ghost" title="Work start time" fields={HR_SETTINGS_FIELDS} action={saveHrSettings} showResult
              initial={{ 'meta.start_time': settings.start_time, 'meta.grace_min': String(settings.grace_min) }} />
          </div>
          <p className="hr-muted" style={{ margin: 0 }}>Clocking in after <b>{settings.start_time}</b> + <b>{settings.grace_min} min</b> counts as late.</p>
        </div>
      ) : null}

      <div className="chips month-chips">
        {months.map(mo => (
          <Link key={mo} href={`/attendance?month=${mo}`} className={`chip${mo === month ? ' edit' : ''}`}>{monthLabel(mo)}</Link>
        ))}
      </div>

      <h2 className="hr-section">{monthLabel(month)} — per person</h2>
      {perPerson.length === 0 ? (
        <div className="empty">No staff yet — add them in <Link href="/staff">Staff</Link>.</div>
      ) : (
        <table className="tbl">
          <thead><tr><th>Staff</th><th>Days present</th><th>Late</th><th>Absent</th><th>Total hours</th></tr></thead>
          <tbody>
            {perPerson.map(p => (
              <tr key={p.s.id}>
                <td data-label="Staff">{p.s.title} <SampleTag r={p.s} /></td>
                <td data-label="Days present">{p.present}</td>
                <td data-label="Late">{p.late ? <span className="hr-late">{p.late}</span> : 0}</td>
                <td data-label="Absent">{p.absent}</td>
                <td data-label="Total hours">{p.hours}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2 className="hr-section">Day by day</h2>
      {inMonth.length === 0 ? (
        <div className="empty">No attendance for {monthLabel(month)} yet.</div>
      ) : (
        <table className="tbl">
          <thead>
            <tr><th>Date</th><th>Staff</th><th>In</th><th>Out</th><th>Hours</th><th>Status</th>{canEdit ? <th aria-label="Actions" /> : null}</tr>
          </thead>
          <tbody>
            {inMonth.map(a => {
              const open = a.status === 'in' && a.due_date !== today
              return (
                <tr key={a.id}>
                  <td data-label="Date">{dayLabel(a.due_date)}</td>
                  <td data-label="Staff">{a.title} <SampleTag r={a} /></td>
                  <td data-label="In">{a.meta?.in ?? '—'}{a.meta?.late ? <span className="hr-late"> · {a.meta.late_min} min late</span> : null}</td>
                  <td data-label="Out">{a.meta?.out ?? (open ? <span className="hr-late">no clock-out</span> : '—')}</td>
                  <td data-label="Hours">{a.meta?.hours ?? '—'}</td>
                  <td data-label="Status"><span className={`pill ${pillFor(a.meta?.late && a.status !== 'absent' ? 'late' : a.status)}`}>{a.status === 'absent' ? 'absent' : a.meta?.late ? 'late' : a.status === 'in' ? 'in' : 'on time'}</span></td>
                  {canEdit ? (
                    <td data-label="" className="act">
                      <span className="row-actions">
                        <HrForm trigger="edit" label={`Fix ${a.title} on ${a.due_date}`} title="Fix attendance" fields={fields}
                          action={saveAttendance.bind(null, a.id)} initial={initialFor(a)} />
                        <HrAct kind="ghost" action={deleteAttendance.bind(null, a.id)} label="Delete" confirmText="Delete this attendance entry?" />
                      </span>
                    </td>
                  ) : null}
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </>
  )
}
