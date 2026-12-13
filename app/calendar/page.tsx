// Calendar — one picture of everything with a date: appointments, reminders, tasks
// due, invoices due, staff leave and document expiries (+ the owner's own Google
// Calendar as grey "busy" blocks once connected). Month view (default) or Week view,
// driven by the address bar: /calendar?view=week&d=2026-12-15. Times are Malaysia time.
import './cal.css'
import Link from 'next/link'
import { headers } from 'next/headers'
import { getRecords } from '@/lib/records'
import { requireTab } from '@/lib/auth'
import { can } from '@/lib/perms'
import {
  KINDS, calRange, dayLabel, groupByDay, isISODate, recordsToEvents, sortEvents, timeLabel, todayMYT,
  type CalEvent, type CalRange, type EventKind,
} from '@/lib/calendar'
import { googleEnv, googleStatus, listBusy, originFrom, redirectUri } from '@/lib/google-calendar'
import { BizTag } from '@/app/_components/BusinessSwitch'
import { AddAppointment, DisconnectGoogle } from './_ui/CalForms'

export const dynamic = 'force-dynamic'

type SP = Record<string, string | string[] | undefined>
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? ''
const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export default async function CalendarPage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireTab('calendar')
  const sp = await searchParams
  const today = todayMYT()
  const view = one(sp.view) === 'week' ? 'week' : 'month'
  const anchor = isISODate(one(sp.d)) ? one(sp.d) : today
  const range = calRange(view, anchor)

  // Each kind shows only if this person may open the tab that owns it.
  const allowed = (k: EventKind) => {
    const tab = KINDS[k].tab
    return k === 'busy' ? can(user, 'appointments', 'view') : !!tab && can(user, tab, 'view')
  }
  const kinds = (Object.keys(KINDS) as EventKind[]).filter(allowed)

  const [rows, gstat] = await Promise.all([getRecords(), googleStatus()])
  const events: CalEvent[] = recordsToEvents(rows, range.from, range.to, allowed)
  if (gstat.connected && allowed('busy')) {
    for (const b of await listBusy(range.from, range.to)) {
      events.push({ key: `g${b.id}`, kind: 'busy', date: b.date, time: b.time, end: b.end, title: b.title })
    }
  }
  const byDay = groupByDay(events)
  const canAdd = can(user, 'appointments', 'edit')
  const shownKinds = kinds.filter(k => k !== 'busy' || gstat.connected)

  const href = (v: string, d: string) => `/calendar?view=${v}&d=${d}`
  const flash = one(sp.google)

  return (
    <>
      <div className="ph-row">
        <h1 className="ph">Calendar</h1>
        {canAdd ? <AddAppointment label="Appointment" defaults={{ due_date: anchor }} key={anchor} /> : null}
      </div>
      <p className="cap">Everything with a date, in one place. Tap a day to see its list. Times are Malaysia time.</p>

      {flash === 'connected' ? <p className="card cal-google"><span className="ok">✓ Google Calendar is connected.</span> New and changed appointments will be copied there.</p> : null}
      {flash === 'error' ? <p className="card cal-google login-error">Google Calendar could not be connected{one(sp.msg) ? `: ${one(sp.msg).slice(0, 160)}` : '.'} Please try again.</p> : null}

      <div className="cal-bar">
        <div className="cal-nav">
          <Link className="cal-arrow" href={href(view, range.prev)} aria-label={view === 'week' ? 'Previous week' : 'Previous month'}>‹</Link>
          <Link className="cal-arrow" href={href(view, range.next)} aria-label={view === 'week' ? 'Next week' : 'Next month'}>›</Link>
          <h2>{range.title}</h2>
          <Link className="btn sm ghost" href={href(view, today)}>Today</Link>
        </div>
        <nav className="cal-views" aria-label="Calendar view">
          <Link className={view === 'month' ? 'on' : ''} href={href('month', anchor)}>Month</Link>
          <Link className={view === 'week' ? 'on' : ''} href={href('week', anchor)}>Week</Link>
        </nav>
      </div>

      <ul className="cal-legend" aria-label="Colour key">
        {shownKinds.map(k => (
          <li key={k} className={`cal-k-${k}`}><span className="cal-swatch" /> {KINDS[k].label}</li>
        ))}
      </ul>

      <div className="cal-layout">
        {view === 'month'
          ? <MonthGrid range={range} byDay={byDay} today={today} />
          : <WeekGrid range={range} byDay={byDay} today={today} />}
        <DayPanel day={anchor} events={byDay.get(anchor) ?? []} canAdd={canAdd} today={today} />
      </div>

      {user.isAdmin ? <GoogleCard /> : null}
    </>
  )
}

function MonthGrid({ range, byDay, today }: { range: CalRange; byDay: Map<string, CalEvent[]>; today: string }) {
  const month = range.anchor.slice(0, 7)
  return (
    <div className="cal-month">
      <div className="cal-dow">{DOW.map(d => <span key={d}>{d}</span>)}</div>
      <div className="cal-cells">
        {range.days.map(d => {
          const list = byDay.get(d) ?? []
          const cls = ['cal-cell', d.slice(0, 7) !== month ? 'out' : '', d === today ? 'today' : '', d === range.anchor ? 'sel' : ''].filter(Boolean).join(' ')
          const dotKinds = [...new Set(list.map(e => e.kind))].slice(0, 5)
          return (
            <Link key={d} href={`/calendar?view=month&d=${d}`} className={cls} scroll={false}
              aria-label={`${dayLabel(d, { weekday: 'long', day: 'numeric', month: 'long' })}: ${list.length} item${list.length === 1 ? '' : 's'}`}>
              <span className="cal-num">{Number(d.slice(8))}</span>
              {list.slice(0, 3).map(e => (
                <span key={e.key} className={`cal-chip cal-k-${e.kind}${isStruck(e) ? ' x' : ''}`} title={e.title}>
                  {e.time ? <b>{shortTime(e.time)}</b> : null}{e.title}
                </span>
              ))}
              {list.length > 3 ? <span className="cal-more">+{list.length - 3} more</span> : null}
              {dotKinds.length ? <span className="cal-dots" aria-hidden="true">{dotKinds.map(k => <i key={k} className={`cal-k-${k}`} />)}</span> : null}
            </Link>
          )
        })}
      </div>
    </div>
  )
}

function WeekGrid({ range, byDay, today }: { range: CalRange; byDay: Map<string, CalEvent[]>; today: string }) {
  return (
    <div className="cal-week">
      {range.days.map((d, i) => {
        const list = byDay.get(d) ?? []
        return (
          <div key={d} className={`cal-wcol${d === today ? ' today' : ''}`}>
            <Link className="cal-whead" href={`/calendar?view=week&d=${d}`} scroll={false}>
              <span>{DOW[i]}</span><b>{Number(d.slice(8))}</b>
            </Link>
            {list.map(e => {
              const body = (
                <>
                  <span className="tm">{e.time ? `${timeLabel(e.time)}${e.end && e.kind !== 'reminder' ? ' – ' + timeLabel(e.end) : ''}` : KINDS[e.kind].label}</span>
                  {e.title}
                </>
              )
              return e.href
                ? <Link key={e.key} href={e.href} className={`cal-wev cal-k-${e.kind}${isStruck(e) ? ' x' : ''}`}>{body}</Link>
                : <span key={e.key} className={`cal-wev cal-k-${e.kind}`}>{body}</span>
            })}
            {list.length === 0 ? <Link className="cal-wadd" href={`/calendar?view=week&d=${d}`} scroll={false}>Free</Link> : null}
          </div>
        )
      })}
    </div>
  )
}

function DayPanel({ day, events, canAdd, today }: { day: string; events: CalEvent[]; canAdd: boolean; today: string }) {
  const list = [...events].sort(sortEvents)
  return (
    <aside className="cal-day" aria-label="The picked day">
      <div className="cal-day-head">
        <h3>{day === today ? 'Today · ' : ''}{dayLabel(day, { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
        {canAdd ? <AddAppointment label="Appointment" defaults={{ due_date: day }} ghost key={day} /> : null}
      </div>
      {list.length === 0 ? (
        <p className="cal-empty">Nothing on this day.</p>
      ) : (
        <ul className="cal-list">
          {list.map(e => (
            <li key={e.key} className={`cal-item cal-k-${e.kind}`}>
              <span className="cal-bar-k" aria-hidden="true" />
              <span className="cal-time">{e.time ? timeLabel(e.time) : 'All day'}</span>
              <span className="cal-what">
                <span className="cal-kind">{KINDS[e.kind].label}</span>{' '}
                {e.href ? <Link href={e.href}>{e.title}</Link> : <span className="t">{e.title}</span>}
                {e.biz ? <BizTag biz={e.biz} /> : null}
                {e.sample ? <span className="pill sample">Sample</span> : null}
                {e.kind === 'appointment' && e.status && e.status !== 'scheduled' ? <span className={`pill ${e.status}`} style={{ marginLeft: 6 }}>{e.status}</span> : null}
                {e.sub ? <span className="cal-sub">{e.sub}</span> : null}
              </span>
            </li>
          ))}
        </ul>
      )}
    </aside>
  )
}

async function GoogleCard() {
  const env = googleEnv()
  const status = await googleStatus()
  const origin = originFrom(await headers())
  const uri = redirectUri(origin)
  return (
    <section className="card cal-google" style={{ marginTop: 22 }}>
      <div className="card-head">
        <h2>Google Calendar</h2>
        {status.connected ? <DisconnectGoogle /> : env.ready ? <a className="btn sm" href="/api/google/connect">Connect Google Calendar</a> : null}
      </div>
      {!env.ready ? (
        <>
          <p>Not set up yet. To copy appointments into your Google Calendar automatically, ask your developer to add <code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code> in Vercel (from Google Cloud Console → APIs &amp; Services → Credentials → OAuth client, type “Web application”, with the Google Calendar API switched on).</p>
          <p>The “Authorised redirect URI” to add there is exactly: <code>{uri}</code></p>
        </>
      ) : status.connected ? (
        <p><span className="ok">✓ Connected</span> to calendar <code>{status.calendarId}</code>. New, changed and cancelled appointments are copied there, and your other Google events show here as grey “busy” blocks. Only you (Admins) can see this card.</p>
      ) : (
        <>
          <p>Ready to connect. Press <b>Connect Google Calendar</b>, sign in with the Google account whose calendar you use, and allow access to calendar events.</p>
          <p>If Google says “redirect_uri_mismatch”, add this exact address to your OAuth client’s “Authorised redirect URIs”: <code>{uri}</code></p>
        </>
      )}
    </section>
  )
}

const isStruck = (e: CalEvent) => e.kind === 'appointment' && (e.status === 'cancelled' || e.status === 'no-show')
const shortTime = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return `${((h + 11) % 12) + 1}${m ? ':' + String(m).padStart(2, '0') : ''}${h < 12 ? 'a' : 'p'}`
}
