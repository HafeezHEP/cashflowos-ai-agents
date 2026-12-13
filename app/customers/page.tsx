import Link from 'next/link'
import { getRecords, m, rm } from '@/lib/records'
import { requireTab } from '@/lib/auth'
import { can } from '@/lib/perms'
import { toEditable } from '@/lib/record-fields'
import { owes } from '@/lib/crm'
import { AddButton, RowActions } from '@/app/_components/RecordEditor'
import { BizTag } from '@/app/_components/BusinessSwitch'
import Empty from '@/app/_components/Empty'
import SampleTag from '@/app/_components/SampleTag'
import '../crm/crm.css'

export const dynamic = 'force-dynamic'

// The Customers tab = everyone who's already bought. Each is a `records` row with
// category='customer'. We show what matters after the sale: how to reach them, how
// much they OWE, when we LAST TOUCHED them, and the NEXT ACTION. Each name opens
// the Customer 360 page (/customers/<id>). The table collapses to stacked cards on
// phones (the .tbl mobile rules + data-label attributes in globals.css).

export default async function Customers() {
  const user = await requireTab('customers')
  const canEdit = can(user, 'customers', 'edit')
  const rows = await getRecords()
  const customers = rows.filter(r => r.category === 'customer')

  // Sort the ones who owe money to the top — that's what needs a nudge.
  customers.sort((a, b) => owes(b) - owes(a))

  return (
    <>
      <div className="ph-row">
        <h1 className="ph">Customers</h1>
        {canEdit ? <AddButton tab="customers" /> : null}
      </div>
      <p className="cap">Who's bought — how to reach them, what they owe, last touch, next action. Tap a name for their full history.</p>

      {customers.length === 0 ? (
        <Empty label="customers" />
      ) : (
        <table className="tbl">
          <thead>
            <tr>
              <th>Customer</th>
              <th>Email</th>
              <th>Phone</th>
              <th>Owes</th>
              <th>Last touch</th>
              <th>Next action</th>
              {canEdit ? <th aria-label="Actions" /> : null}
            </tr>
          </thead>
          <tbody>
            {customers.map(r => {
              const owed = owes(r)
              const email = r.meta?.email ? String(r.meta.email) : ''
              const phone = r.meta?.phone ? String(r.meta.phone) : ''
              return (
                <tr key={r.id}>
                  <td data-label="Customer">
                    <span>
                      <Link className="crm-name" href={`/customers/${r.id}`}>{r.title}</Link>{' '}
                      <BizTag biz={r.meta?.business} /> <SampleTag r={r} />
                      {r.meta?.company ? <span className="crm-sub">{String(r.meta.company)}</span> : null}
                    </span>
                  </td>
                  <td data-label="Email" className="crm-contact">{email ? <a href={`mailto:${email}`}>{email}</a> : '—'}</td>
                  <td data-label="Phone" className="crm-contact">{phone ? <a href={`tel:${phone.replace(/[^\d+]/g, '')}`}>{phone}</a> : '—'}</td>
                  <td data-label="Owes">
                    {owed > 0 ? (
                      <span className="pill overdue">{rm(owed)}</span>
                    ) : (
                      <span className="pill paid">Nothing</span>
                    )}
                  </td>
                  <td data-label="Last touch">{m(r, 'last_touch')}</td>
                  <td data-label="Next action">{m(r, 'next')}</td>
                  {canEdit ? (
                    <td data-label="" className="act"><RowActions tab="customers" record={toEditable(r)} /></td>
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
