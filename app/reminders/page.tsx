// Reminders — little nudges with a date and time ("Pay SOCSO/EPF by 15th").
// The robot sends due ones to the owner on Telegram every 5 minutes and they show in
// the top-bar bell. Repeating reminders roll forward to their next date when ticked.
//
// Who sees what:
//  • People with the Reminders tab: every reminder (editors can also add / edit / delete).
//  • Everyone else (reached from the bell): only the reminders meant for them
//    ('all' or their username), and they can tick those off.
import '../calendar/cal.css'
import Link from 'next/link'
import { getRecords, type Rec } from '@/lib/records'
import { listUsers, requireUser } from '@/lib/auth'
import { can } from '@/lib/perms'
import { toEditable } from '@/lib/record-fields'
import { todayMYT } from '@/lib/calendar'
import { forLabel, isDue, isForUser, isOpen, repeatOf, safeLink, whenText } from '@/lib/reminders'
import SampleTag from '@/app/_components/SampleTag'
import Stat from '@/app/_components/Stat'
import { AddReminder, ReminderActions } from '../calendar/_ui/CalForms'

export const dynamic = 'force-dynamic'

type SP = Record<string, string | string[] | undefined>
type Show = 'due' | 'upcoming' | 'done'
const REPEAT_TXT = { none: '', daily: 'Every day', weekly: 'Every week', monthly: 'Every month' } as const

const byDue = (a: Rec, b: Rec) => {
  const ka = `${a.due_date ?? '9999'} ${a.meta?.time ?? '09:00'}`
  const kb = `${b.due_date ?? '9999'} ${b.meta?.time ?? '09:00'}`
  return ka < kb ? -1 : ka > kb ? 1 : 0
}

export default async function Reminders({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireUser()
  if (user.portalCustomerId) return null
  const canView = can(user, 'reminders', 'view')
  const canEdit = can(user, 'reminders', 'edit')
  const sp = await searchParams
  const raw = Array.isArray(sp.show) ? sp.show[0] : sp.show
  const show: Show = raw === 'upcoming' || raw === 'done' ? raw : 'due'
  const today = todayMYT()
  const now = Date.now()

  const all = (await getRecords()).filter(r => r.category === 'reminder')
  const rows = canView ? all : all.filter(r => isForUser(r, user))

  const due = rows.filter(r => isOpen(r) && !!r.due_date && r.due_date <= today).sort(byDue)
  const upcoming = rows.filter(r => isOpen(r) && (!r.due_date || r.due_date > today)).sort(byDue)
  const done = rows.filter(r => !isOpen(r))
    .sort((a, b) => String(b.meta?.done_at ?? b.due_date ?? '').localeCompare(String(a.meta?.done_at ?? a.due_date ?? '')))
    .slice(0, 60)
  const list = show === 'due' ? due : show === 'upcoming' ? upcoming : done
  const overdue = due.filter(r => r.due_date! < today).length

  const suggest = canEdit ? { 'meta.for': (await listUsers()).map(u => u.username) } : undefined

  return (
    <>
      <div className="ph-row">
        <h1 className="ph">Reminders</h1>
        {canEdit ? <AddReminder suggest={suggest} defaults={{ due_date: today }} /> : null}
      </div>
      <p className="cap">
        {canView
          ? 'Nudges for you and the team. Due ones go to your Telegram and show in the bell at the top.'
          : 'Reminders meant for you. Tick them off when they are done.'}
      </p>

      <div className="grid">
        <Stat label="Due now & overdue" value={due.filter(r => isDue(r, now)).length} yes={overdue > 0} />
        <Stat label="Overdue (past days)" value={overdue} yes={overdue > 0} />
        <Stat label="Upcoming" value={upcoming.length} />
      </div>

      <nav className="cal-tabs" aria-label="Which reminders">
        <Link href="/reminders" className={show === 'due' ? 'on' : ''}>Due today & overdue ({due.length})</Link>
        <Link href="/reminders?show=upcoming" className={show === 'upcoming' ? 'on' : ''}>Upcoming ({upcoming.length})</Link>
        <Link href="/reminders?show=done" className={show === 'done' ? 'on' : ''}>Done</Link>
      </nav>

      {list.length === 0 ? (
        <p className="cal-empty">
          {show === 'due' ? 'All clear — nothing due right now.' : show === 'upcoming' ? 'Nothing coming up.' : 'Nothing ticked off yet.'}
        </p>
      ) : (
        <table className="tbl">
          <thead>
            <tr>
              <th>Reminder</th>
              <th>When</th>
              <th>For</th>
              <th>Status</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {list.map(r => {
              const s = (r.status || 'pending').toLowerCase()
              const late = isOpen(r) && !!r.due_date && r.due_date < today
              const link = safeLink(r.meta?.link)
              const rep = REPEAT_TXT[repeatOf(r)]
              const canTick = canEdit || isForUser(r, user)
              return (
                <tr key={r.id}>
                  <td data-label="Reminder">
                    {link ? <Link href={link}>{r.title}</Link> : r.title} <SampleTag r={r} />
                    {r.notes ? <span className="cal-muted">{r.notes}</span> : null}
                  </td>
                  <td data-label="When">
                    <span className={late ? 'rem-over' : undefined}>{late ? 'Overdue · ' : ''}{whenText(r)}</span>
                    {rep ? <span className="cal-muted">🔁 {rep}</span> : null}
                  </td>
                  <td data-label="For">{forLabel(r.meta?.for)}</td>
                  <td data-label="Status"><span className={`pill ${late ? 'overdue' : s}`}>{late ? 'overdue' : s}</span></td>
                  <td data-label="" className="act">
                    <ReminderActions record={toEditable(r)} canEdit={canEdit} canTick={canTick} suggest={suggest} />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </>
  )
}
