import Link from 'next/link'
import type { Rec } from '@/lib/records'
import { leaveCovers } from '@/lib/hr'

// "Who's off today" + "Clocked in today": two small cards shown on top of Staff
// (and Attendance). Server component — it only formats rows it is given.
export default function TodayStrip({ staff, leaves, attendance, today }: { staff: Rec[]; leaves: Rec[]; attendance: Rec[]; today: string }) {
  const off = leaves.filter(l => leaveCovers(l, today))
  const todays = attendance.filter(a => a.due_date === today && a.status !== 'absent')
  const names = new Map(staff.map(s => [s.id, s.title]))
  return (
    <div className="hr-strip">
      <div className="card">
        <div className="card-head"><h2>Who&apos;s off today</h2><Link className="hr-muted" href="/leave">Leave →</Link></div>
        {off.length ? (
          <div className="hr-people">
            {off.map(l => (
              <span key={l.id} className="hr-person off">
                {names.get(Number(l.meta?.staff_id)) ?? l.title} <small>{l.meta?.type}{l.meta?.half_day ? ' · ½ day' : ''}</small>
              </span>
            ))}
          </div>
        ) : <p className="hr-none">Everyone is in today.</p>}
      </div>
      <div className="card">
        <div className="card-head"><h2>Clocked in today</h2><Link className="hr-muted" href="/attendance">Attendance →</Link></div>
        {todays.length ? (
          <div className="hr-people">
            {todays.map(a => (
              <span key={a.id} className={`hr-person ${a.meta?.late ? 'late' : 'in'}`}>
                {a.title} <small>{a.meta?.in ?? '—'}{a.meta?.late ? ` · ${a.meta.late_min} min late` : ''}{a.status === 'done' ? ' · left' : ''}</small>
              </span>
            ))}
          </div>
        ) : <p className="hr-none">Nobody has clocked in yet.</p>}
      </div>
    </div>
  )
}
