// Appointments — every meeting with a customer or lead, across the three businesses.
// Today / Upcoming / Past. Adding, editing and the quick buttons all save through
// app/_actions/calendar.ts, which also copies the appointment to Google Calendar.
import '../calendar/cal.css'
import { getRecords, type Rec } from '@/lib/records'
import { requireTab } from '@/lib/auth'
import { can } from '@/lib/perms'
import { toEditable } from '@/lib/record-fields'
import { isBusinessKey } from '@/lib/business-names'
import { addDays, dayLabel, isISODate, timeLabel, todayMYT } from '@/lib/calendar'
import { BizTag } from '@/app/_components/BusinessSwitch'
import Empty from '@/app/_components/Empty'
import SampleTag from '@/app/_components/SampleTag'
import Stat from '@/app/_components/Stat'
import { AddAppointment, AppointmentActions, EditAppointmentNow } from '../calendar/_ui/CalForms'

export const dynamic = 'force-dynamic'

type SP = Record<string, string | string[] | undefined>
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? ''
const clip = (s: string, n = 200) => s.trim().slice(0, n)

const byWhen = (a: Rec, b: Rec) => {
  const ka = `${a.due_date ?? '9999'} ${a.meta?.time ?? '99'}`
  const kb = `${b.due_date ?? '9999'} ${b.meta?.time ?? '99'}`
  return ka < kb ? -1 : ka > kb ? 1 : 0
}

export default async function Appointments({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireTab('appointments')
  const canEdit = can(user, 'appointments', 'edit')
  const sp = await searchParams
  const today = todayMYT()

  const rows = (await getRecords()).filter(r => r.category === 'appointment')
  const todays = rows.filter(r => r.due_date === today).sort(byWhen)
  const upcoming = rows.filter(r => r.due_date && r.due_date > today).sort(byWhen)
  const past = rows.filter(r => !r.due_date || r.due_date < today).sort((a, b) => byWhen(b, a)).slice(0, 60)

  const weekEnd = addDays(today, 6)
  const thisWeek = rows.filter(r => r.due_date && r.due_date >= today && r.due_date <= weekEnd && r.status === 'scheduled').length
  const since = addDays(today, -30)
  const recent = rows.filter(r => r.due_date && r.due_date >= since && r.due_date < today)
  const noShows = recent.filter(r => r.status === 'no-show').length

  // Prefill link from the CRM: /appointments?new=1&with=&email=&phone=&lead=&customer=&biz=
  const prefill = canEdit && one(sp.new) === '1'
  const withName = clip(one(sp.with), 120)
  const defaults: Record<string, string> = {}
  if (prefill) {
    if (withName) { defaults['title'] = `Meeting — ${withName}`; defaults['meta.customer'] = withName }
    if (one(sp.email)) defaults['meta.customer_email'] = clip(one(sp.email))
    if (one(sp.phone)) defaults['meta.customer_phone'] = clip(one(sp.phone), 40)
    if (isBusinessKey(one(sp.biz))) defaults['meta.business'] = one(sp.biz)
    defaults['due_date'] = isISODate(one(sp.d)) ? one(sp.d) : today
  }
  const extra = prefill ? { lead_id: one(sp.lead) || undefined, customer_id: one(sp.customer) || undefined } : undefined
  const editId = Number(one(sp.edit))
  const editRow = canEdit && editId ? rows.find(r => r.id === editId) : undefined

  return (
    <>
      <div className="ph-row">
        <h1 className="ph">Appointments</h1>
        {canEdit ? (
          <AddAppointment
            key={prefill ? 'prefill' : 'plain'}
            defaults={prefill ? defaults : undefined}
            extra={extra}
            autoOpen={prefill}
            closeTo={prefill ? '/appointments' : undefined}
          />
        ) : null}
      </div>
      <p className="cap">Meetings with customers and leads. Times are Malaysia time.</p>
      {editRow ? <EditAppointmentNow record={toEditable(editRow)} closeTo="/appointments" /> : null}

      <div className="grid">
        <Stat label="Today" value={todays.filter(r => r.status === 'scheduled').length} />
        <Stat label="Next 7 days" value={thisWeek} />
        <Stat label="Upcoming" value={upcoming.filter(r => r.status === 'scheduled').length} />
        <Stat label="No-shows (30 days)" value={noShows} yes={noShows > 0} />
      </div>

      {rows.length === 0 ? (
        <Empty label="appointments" />
      ) : (
        <>
          <Section title="Today" rows={todays} canEdit={canEdit} empty="Nothing booked for today." />
          <Section title="Upcoming" rows={upcoming} canEdit={canEdit} empty="Nothing booked ahead yet." />
          <Section title="Past" rows={past} canEdit={canEdit} empty="No past appointments." />
        </>
      )}
    </>
  )
}

function Section({ title, rows, canEdit, empty }: { title: string; rows: Rec[]; canEdit: boolean; empty: string }) {
  return (
    <section className="cal-sec">
      <h2>{title} <span className="n">{rows.length}</span></h2>
      {rows.length === 0 ? (
        <p className="cal-empty">{empty}</p>
      ) : (
        <table className="tbl">
          <thead>
            <tr>
              <th>When</th>
              <th>Appointment</th>
              <th>Customer</th>
              <th>Where</th>
              <th>Status</th>
              {canEdit ? <th aria-label="Actions" /> : null}
            </tr>
          </thead>
          <tbody>
            {rows.map(r => {
              const s = (r.status || 'scheduled').toLowerCase()
              const contact = [r.meta?.customer_phone, r.meta?.customer_email].filter(Boolean).join(' · ')
              return (
                <tr key={r.id}>
                  <td data-label="When" className="cal-when">
                    <b>{r.due_date ? dayLabel(r.due_date) : 'No date'}</b>
                    <span>{timeLabel(r.meta?.time) || 'Any time'}{r.meta?.duration_min ? ` · ${r.meta.duration_min} min` : ''}</span>
                  </td>
                  <td data-label="Appointment">
                    {r.title} <BizTag biz={r.meta?.business} /> <SampleTag r={r} />
                    {r.meta?.gcal_error ? <span className="cal-nosync" title="Google Calendar could not be updated for this one">not synced</span> : null}
                    {r.meta?.owner ? <span className="cal-muted">Run by {r.meta.owner}</span> : null}
                  </td>
                  <td data-label="Customer">
                    {r.meta?.customer || '—'}
                    {contact ? <span className="cal-muted">{contact}</span> : null}
                  </td>
                  <td data-label="Where">{r.meta?.location || '—'}</td>
                  <td data-label="Status"><span className={`pill ${s}`}>{s === 'no-show' ? 'no-show' : s}</span></td>
                  {canEdit ? (
                    <td data-label="" className="act"><AppointmentActions record={toEditable(r)} /></td>
                  ) : null}
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </section>
  )
}
