import { redirect } from 'next/navigation'
import { getCurrentUser, homeFor } from '@/lib/auth'
import { rm, todayISO } from '@/lib/records'
import { isQuote, isOverdueInvoice } from '@/lib/invoices'
import { portalCustomer, portalDocs } from '@/lib/portal'
import ActionButton from '@/app/_components/ActionButton'
import Stat from '@/app/_components/Stat'
import { acceptQuote } from './actions'

export const dynamic = 'force-dynamic'

// The CUSTOMER portal: a customer sees only their own quotes, invoices and balance.
export default async function Portal() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')
  if (user.mustChangePassword) redirect('/account?first=1')
  if (!user.portalCustomerId) redirect(homeFor(user))
  const cust = await portalCustomer(user.portalCustomerId)
  if (!cust) {
    return (
      <div className="portal">
        <h1 className="ph">Welcome</h1>
        <p className="cap">Your account isn&apos;t linked to a customer yet. Please contact High End Point.</p>
      </div>
    )
  }
  const today = todayISO()
  const docs = await portalDocs(cust.company)
  const quotes = docs.filter(isQuote)
  const invoices = docs.filter(r => !isQuote(r) && r.status !== 'cancelled')
  const openQuotes = quotes.filter(r => r.status === 'sent')
  const unpaid = invoices.filter(r => r.status !== 'paid')
  const overdue = unpaid.filter(r => isOverdueInvoice(r, today))
  const paid = invoices.filter(r => r.status === 'paid')
  const total = (l: typeof docs) => rm(l.reduce((s, r) => s + Number(r.amount || 0), 0))
  const byNewest = (a: (typeof docs)[number], b: (typeof docs)[number]) => String(b.meta?.number || '').localeCompare(String(a.meta?.number || ''))

  return (
    <div className="portal">
      <h1 className="ph">Hello, {user.displayName}</h1>
      <p className="cap">Your account with High End Point · {cust.company}</p>

      <div className="grid">
        <Stat label={`To pay (${unpaid.length})`} value={total(unpaid)} yes={overdue.length > 0} />
        <Stat label={`Quotes waiting (${openQuotes.length})`} value={total(openQuotes)} />
        <Stat label={`Paid (${paid.length})`} value={total(paid)} />
      </div>

      <h2 className="portal-h">Quotes for you</h2>
      {openQuotes.length === 0 ? <p className="cap">No quotes waiting for you.</p> : (
        <div className="portal-list">
          {openQuotes.sort(byNewest).map(q => (
            <div className="portal-card" key={q.id}>
              <div>
                <p className="pc-t">{q.meta?.number} · {q.meta?.items || 'Quote'}</p>
                <p className="pc-s">Valid until {q.due_date ?? '—'}</p>
              </div>
              <div className="pc-end">
                <b className="nowrap">{rm(q.amount)}</b>
                <ActionButton action={acceptQuote.bind(null, q.id)} label="Accept quote" showResult
                  confirmText={`Accept ${q.meta?.number} for ${rm(q.amount)}?`} />
              </div>
            </div>
          ))}
        </div>
      )}

      <h2 className="portal-h">Your invoices</h2>
      {invoices.length === 0 ? <p className="cap">No invoices yet.</p> : (
        <div className="portal-list">
          {invoices.sort(byNewest).map(r => {
            const od = isOverdueInvoice(r, today)
            const status = r.status === 'paid' ? 'paid' : od ? 'overdue' : 'due'
            return (
              <div className="portal-card" key={r.id}>
                <div>
                  <p className="pc-t">{r.meta?.number} · {r.meta?.items || 'Invoice'}</p>
                  <p className="pc-s">{r.status === 'paid' ? `Paid${r.meta?.paid_on ? ' on ' + r.meta.paid_on : ''}` : `Due ${r.due_date ?? '—'}`}</p>
                </div>
                <div className="pc-end">
                  <b className="nowrap">{rm(r.amount)}</b>
                  <span className={`pill ${status === 'due' ? 'open' : status}`}>{status}</span>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {quotes.some(q => q.status === 'accepted' && !q.meta?.invoice_number) ? (
        <p className="cap" style={{ marginTop: 14 }}>Accepted quotes will turn into invoices here once we raise them.</p>
      ) : null}
      <p className="cap" style={{ marginTop: 18 }}>Questions about a quote or invoice? Contact High End Point and quote the number shown.</p>
    </div>
  )
}
