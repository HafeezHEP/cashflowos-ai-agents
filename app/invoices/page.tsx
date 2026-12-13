import { getRecords, m, rm, todayISO } from '@/lib/records'
import { requireTab } from '@/lib/auth'
import { can } from '@/lib/perms'
import { toEditable } from '@/lib/record-fields'
import { isOverdueInvoice, isQuote } from '@/lib/invoices'
import { AddButton, RowActions } from '@/app/_components/RecordEditor'
import Empty from '@/app/_components/Empty'
import Stat from '@/app/_components/Stat'
import SampleTag from '@/app/_components/SampleTag'
import { BizTag } from '@/app/_components/BusinessSwitch'
import { PaidButton, ToInvoiceButton } from './FlowButtons'

export const dynamic = 'force-dynamic'

// Invoices & Quotes. category='invoice'; meta.doc_type says Quote or Invoice.
// The flow: Quote → (customer accepts) → Invoice → (customer pays) → Cash In.
export default async function Invoices() {
  const user = await requireTab('invoices')
  const canEdit = can(user, 'invoices', 'edit')
  const canPay = canEdit && can(user, 'cash-in', 'edit')
  const today = todayISO()
  const year = today.slice(0, 4)
  const rows = (await getRecords()).filter(r => r.category === 'invoice')
  // Newest first (by the date it was raised), so the latest quotes and invoices are on top.

  const quotes = rows.filter(isQuote)
  const invoices = rows.filter(r => !isQuote(r))
  const openQuotes = quotes.filter(r => ['draft', 'sent'].includes(r.status))
  const unpaid = invoices.filter(r => !['paid', 'cancelled', 'draft'].includes(r.status))
  const overdue = invoices.filter(r => isOverdueInvoice(r, today))
  const paidYear = invoices.filter(r => r.status === 'paid' && String(r.meta?.paid_on || r.due_date || '').startsWith(year))

  const sumOf = (list: typeof rows) => list.reduce((s, r) => s + Number(r.amount || 0), 0)

  return (
    <>
      <div className="ph-row">
        <h1 className="ph">Invoices &amp; Quotes</h1>
        {canEdit ? <AddButton tab="invoices" /> : null}
      </div>
      <p className="cap">Quote → customer accepts → invoice → customer pays → it lands in Cash In.</p>

      <div className="grid">
        <Stat label={`Open quotes (${openQuotes.length})`} value={rm(sumOf(openQuotes))} />
        <Stat label={`Unpaid invoices (${unpaid.length})`} value={rm(sumOf(unpaid))} />
        <Stat label={`Overdue (${overdue.length})`} value={rm(sumOf(overdue))} yes={overdue.length > 0} />
        <Stat label={`Paid in ${year}`} value={rm(sumOf(paidYear))} />
      </div>

      {rows.length === 0 ? (
        <Empty label="quotes or invoices" />
      ) : (
        <table className="tbl">
          <thead>
            <tr>
              <th>Number</th>
              <th>Customer</th>
              <th>Covers</th>
              <th>Total</th>
              <th>Due / valid until</th>
              <th>Status</th>
              {canEdit ? <th aria-label="Actions" /> : null}
            </tr>
          </thead>
          <tbody>
            {rows.map(r => {
              const quote = isQuote(r)
              const od = isOverdueInvoice(r, today)
              const status = od ? 'overdue' : r.status
              return (
                <tr key={r.id}>
                  <td data-label="Number">
                    <span className={`pill ${quote ? 'nurture' : 'open'}`} style={{ marginRight: 6 }}>{quote ? 'Quote' : 'Invoice'}</span>
                    <span className="nowrap">{m(r, 'number')}</span> <SampleTag r={r} />
                  </td>
                  <td data-label="Customer">{r.title} <BizTag biz={r.meta?.business} /></td>
                  <td data-label="Covers">{m(r, 'items')}</td>
                  <td data-label="Total" className="nowrap">{rm(r.amount)}</td>
                  <td data-label="Due / valid until" className="nowrap">{r.due_date ?? '—'}</td>
                  <td data-label="Status"><span className={`pill ${status}`}>{status}</span></td>
                  {canEdit ? (
                    <td data-label="" className="act">
                      <span className="row-actions">
                        {quote && !r.meta?.invoice_number && ['draft', 'sent', 'accepted'].includes(r.status) ? <ToInvoiceButton id={r.id} number={String(r.meta?.number ?? 'this quote')} /> : null}
                        {!quote && canPay && !['paid', 'cancelled'].includes(r.status) ? (
                          <PaidButton id={r.id} number={String(r.meta?.number ?? 'this invoice')} amount={rm(r.amount)} />
                        ) : null}
                        <RowActions tab="invoices" record={toEditable(r)} />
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
