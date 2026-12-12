import { getRecords, m, rm, todayISO } from '@/lib/records'
import { requireTab } from '@/lib/auth'
import { can } from '@/lib/perms'
import { toEditable } from '@/lib/record-fields'
import { AddButton, RowActions } from '@/app/_components/RecordEditor'
import ActionButton from '@/app/_components/ActionButton'
import Empty from '@/app/_components/Empty'
import Stat from '@/app/_components/Stat'
import SampleTag from '@/app/_components/SampleTag'
import { payPO, receivePO } from './actions'

export const dynamic = 'force-dynamic'

// Purchase Orders = what you buy from suppliers. category='po'.
// The flow: order → goods arrive (Received adds the qty to Inventory) → pay (posts to Cash Out).
const LABEL: Record<string, string> = { ordered: 'ordered', received: 'received · unpaid', paid: 'paid · awaiting delivery', done: 'done', draft: 'draft', cancelled: 'cancelled' }
const PILL: Record<string, string> = { ordered: 'open', received: 'pending', paid: 'pending', done: 'done', draft: 'draft', cancelled: 'nurture' }

export default async function PurchaseOrders() {
  const user = await requireTab('purchase-orders')
  const canEdit = can(user, 'purchase-orders', 'edit')
  const canReceive = canEdit && can(user, 'inventory', 'edit')
  const canPay = canEdit && can(user, 'cash-out', 'edit')
  const today = todayISO()
  const rows = (await getRecords()).filter(r => r.category === 'po')
  const live = rows.filter(r => !['draft', 'cancelled'].includes(r.status))
  const awaitingDelivery = live.filter(r => !r.meta?.received_on)
  const awaitingPayment = live.filter(r => !r.meta?.paid_on)
  const late = awaitingDelivery.filter(r => r.due_date && r.due_date < today)
  const paidYear = rows.filter(r => String(r.meta?.paid_on || '').startsWith(today.slice(0, 4)))
  const total = (l: typeof rows) => rm(l.reduce((s, r) => s + Number(r.amount || 0), 0))

  return (
    <>
      <div className="ph-row">
        <h1 className="ph">Purchase Orders</h1>
        {canEdit ? <AddButton tab="purchase-orders" /> : null}
      </div>
      <p className="cap">Order from a supplier → goods arrive (stock goes up) → pay (lands in Cash Out).</p>

      <div className="grid">
        <Stat label={`Awaiting delivery (${awaitingDelivery.length})`} value={total(awaitingDelivery)} />
        <Stat label={`Late deliveries (${late.length})`} value={total(late)} yes={late.length > 0} />
        <Stat label={`To pay (${awaitingPayment.length})`} value={total(awaitingPayment)} />
        <Stat label={`Paid in ${today.slice(0, 4)}`} value={total(paidYear)} />
      </div>

      {rows.length === 0 ? (
        <Empty label="purchase orders" />
      ) : (
        <table className="tbl">
          <thead>
            <tr>
              <th>PO</th>
              <th>Supplier</th>
              <th>Item</th>
              <th>Total</th>
              <th>Expected</th>
              <th>Status</th>
              {canEdit ? <th aria-label="Actions" /> : null}
            </tr>
          </thead>
          <tbody>
            {rows.map(r => {
              const open = !['draft', 'cancelled'].includes(r.status)
              const isLate = open && !r.meta?.received_on && !!r.due_date && r.due_date < today
              return (
                <tr key={r.id}>
                  <td data-label="PO"><span className="nowrap">{m(r, 'number')}</span> <SampleTag r={r} /></td>
                  <td data-label="Supplier">{r.title}</td>
                  <td data-label="Item">{m(r, 'product')} × {m(r, 'qty')}</td>
                  <td data-label="Total" className="nowrap">{rm(r.amount)}</td>
                  <td data-label="Expected" className="nowrap" style={isLate ? { color: 'var(--rust)' } : undefined}>{r.due_date ?? '—'}</td>
                  <td data-label="Status"><span className={`pill ${isLate ? 'overdue' : PILL[r.status] ?? r.status}`}>{isLate ? 'late' : LABEL[r.status] ?? r.status}</span></td>
                  {canEdit ? (
                    <td data-label="" className="act">
                      <span className="row-actions">
                        {open && canReceive && !r.meta?.received_on ? (
                          <ActionButton action={receivePO.bind(null, r.id)} label="Received" ghost showResult
                            confirmText={`Goods for ${r.meta?.number} arrived? This adds ${r.meta?.qty} to "${r.meta?.product}" stock.`} />
                        ) : null}
                        {open && canPay && !r.meta?.paid_on ? (
                          <ActionButton action={payPO.bind(null, r.id)} label="Paid"
                            confirmText={`Paid ${r.title} ${rm(r.amount)} for ${r.meta?.number}? This adds it to Cash Out.`} />
                        ) : null}
                        <RowActions tab="purchase-orders" record={toEditable(r)} />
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
