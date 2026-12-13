import Link from 'next/link'
import { getRecords, rm } from '@/lib/records'
import { requireTab } from '@/lib/auth'
import { can } from '@/lib/perms'
import { toEditable } from '@/lib/record-fields'
import { todayMYT } from '@/lib/brief'
import { KIND_TAB, bookLink, customerTimeline, customerTotals, owes, waDigits, type TimelineKind } from '@/lib/crm'
import { RowActions } from '@/app/_components/RecordEditor'
import { BizTag } from '@/app/_components/BusinessSwitch'
import SampleTag from '@/app/_components/SampleTag'
import Stat from '@/app/_components/Stat'
import '../../crm/crm.css'

export const dynamic = 'force-dynamic'

// Customer 360: one customer on one page — how to reach them, what they owe, and
// everything that happened with them (quotes & invoices, payments, appointments and
// the lead they came from), newest first. Rows from other tabs only show when the
// user may view that tab. Reads every business so a direct link always works.

export default async function Customer360({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireTab('customers')
  const canEdit = can(user, 'customers', 'edit')
  const id = Number((await params).id)
  const rows = await getRecords({ allBusinesses: true })
  const c = Number.isInteger(id) && id > 0 ? rows.find(r => r.id === id && r.category === 'customer') : undefined

  if (!c) {
    return (
      <div className="card crm-missing">
        <h1 className="ph">We couldn't find that customer</h1>
        <p>They may have been deleted, or the link is not quite right.</p>
        <Link className="btn sm" href="/customers">Back to Customers</Link>
      </div>
    )
  }

  const today = todayMYT()
  const allowed = (k: TimelineKind) => can(user, KIND_TAB[k], 'view')
  const timeline = customerTimeline(c, rows, allowed)
  const totals = customerTotals(c, rows, today)

  const email = c.meta?.email ? String(c.meta.email) : ''
  const phone = c.meta?.phone ? String(c.meta.phone) : ''
  const wa = waDigits(phone)
  const owed = owes(c)
  const book = bookLink({ with: c.title, email, phone, customer: c.id, biz: c.meta?.business })

  return (
    <>
      <Link className="crm-back" href="/customers">← All customers</Link>

      <div className="card">
        <div className="crm-head">
          <div>
            <h1 className="ph">{c.title} <BizTag biz={c.meta?.business} /> <SampleTag r={c} /></h1>
            {c.meta?.company ? <p className="crm-co">{String(c.meta.company)}</p> : null}
            <p className="crm-facts">
              <span>Owes <b className={owed > 0 ? 'crm-owes' : ''}>{owed > 0 ? rm(owed) : 'nothing'}</b></span>
              {c.meta?.since ? <span>Customer since <b>{String(c.meta.since)}</b></span> : null}
              {c.meta?.last_touch ? <span>Last touch <b>{String(c.meta.last_touch)}</b></span> : null}
              {c.meta?.next ? <span>Next <b>{String(c.meta.next)}</b></span> : null}
            </p>
          </div>
          {canEdit ? <RowActions tab="customers" record={toEditable(c)} /> : null}
        </div>

        <div className="crm-contacts">
          {email ? <a className="btn sm ghost" href={`mailto:${email}`}>✉️ Email</a> : null}
          {phone ? <a className="btn sm ghost" href={`tel:${phone.replace(/[^\d+]/g, '')}`}>📞 Call</a> : null}
          {wa ? <a className="btn sm ghost" href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer">💬 WhatsApp</a> : null}
          {can(user, 'appointments', 'edit') ? <Link className="btn sm" href={book}>📅 Book appointment</Link> : null}
          {!email && !phone ? <span className="cap" style={{ margin: 0 }}>No email or phone yet — add them with Edit.</span> : null}
        </div>
      </div>

      <div className="grid">
        {can(user, 'cash-in', 'view') ? <Stat label="Lifetime paid" value={rm(totals.paid)} /> : null}
        {can(user, 'invoices', 'view') ? <Stat label="Outstanding" value={rm(totals.outstanding)} yes={totals.outstanding > 0} /> : null}
        {can(user, 'appointments', 'view') ? <Stat
          label="Next appointment"
          value={totals.next ? `${totals.next.due_date}${totals.next.meta?.time ? ' ' + totals.next.meta.time : ''}` : 'None booked'}
        /> : null}
      </div>

      <div className="card">
        <div className="card-head"><h2>History</h2></div>
        {timeline.length === 0 ? (
          <p className="cap" style={{ margin: 0 }}>Nothing linked to {c.title} yet. Quotes, invoices, payments and appointments under this name show up here.</p>
        ) : (
          <ul className="crm-tl">
            {timeline.map(t => (
              <li key={`${t.kind}-${t.id}`}>
                <span className="crm-tl-date">{t.date || '—'}</span>
                <span className="crm-tl-main">
                  <span className={`crm-kind crm-k-${t.kind}`}>{t.label}</span>
                  <Link href={t.href}>{t.title}</Link>
                </span>
                <span className="crm-tl-end">
                  {t.amount !== null ? rm(t.amount) : null}
                  {t.status ? <span className={`pill ${t.status.toLowerCase()}`}>{t.status}</span> : null}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="card">
        <div className="card-head"><h2>Notes</h2></div>
        {c.notes ? <p className="crm-notes">{c.notes}</p> : <p className="cap" style={{ margin: 0 }}>No notes yet.</p>}
      </div>
    </>
  )
}
