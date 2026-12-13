import { getRecords, m, rm, type Rec } from '@/lib/records'
import { requireTab } from '@/lib/auth'
import { can } from '@/lib/perms'
import { toEditable } from '@/lib/record-fields'
import { AddButton, RowActions } from '@/app/_components/RecordEditor'
import Empty from '@/app/_components/Empty'
import Stat from '@/app/_components/Stat'
import SampleTag from '@/app/_components/SampleTag'
import { BizTag } from '@/app/_components/BusinessSwitch'

export const dynamic = 'force-dynamic'

// Inventory = what you sell. category='product'. Products carry stock; services
// don't (stock left blank). Anything at or under its re-order level is flagged.
const isService = (r: Rec) => String(r.meta?.kind || '').toLowerCase() === 'service'
const hasStock = (r: Rec) => !isService(r) && r.meta?.stock !== undefined && r.meta?.stock !== null && r.meta?.stock !== ''
const isLow = (r: Rec) => hasStock(r) && Number(r.meta.stock) <= Number(r.meta?.reorder ?? 0)

export default async function Inventory() {
  const user = await requireTab('inventory')
  const canEdit = can(user, 'inventory', 'edit')
  const rows = (await getRecords()).filter(r => r.category === 'product')
  rows.sort((a, b) => Number(isLow(b)) - Number(isLow(a)) || Number(isService(a)) - Number(isService(b)) || a.title.localeCompare(b.title))

  const products = rows.filter(r => !isService(r)).length
  const services = rows.filter(isService).length
  const low = rows.filter(isLow).length
  const stockValue = rows.filter(hasStock).reduce((s, r) => s + Number(r.meta.stock) * Number(r.meta?.cost ?? r.amount ?? 0), 0)

  return (
    <>
      <div className="ph-row">
        <h1 className="ph">Inventory</h1>
        {canEdit ? <AddButton tab="inventory" /> : null}
      </div>
      <p className="cap">What you sell — products with stock, and service packages.</p>

      <div className="grid">
        <Stat label="Products" value={products} />
        <Stat label="Services" value={services} />
        <Stat label="Low stock" value={low} yes={low > 0} />
        <Stat label="Stock value (at cost)" value={rm(stockValue)} />
      </div>

      {rows.length === 0 ? (
        <Empty label="products or services" />
      ) : (
        <table className="tbl">
          <thead>
            <tr>
              <th>Item</th>
              <th>Type</th>
              <th>Code</th>
              <th>Price</th>
              <th>In stock</th>
              <th>Status</th>
              {canEdit ? <th aria-label="Actions" /> : null}
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.id}>
                <td data-label="Item">{r.title} <BizTag biz={r.meta?.business} /> <SampleTag r={r} /></td>
                <td data-label="Type">{m(r, 'kind')}</td>
                <td data-label="Code">{m(r, 'sku')}</td>
                <td data-label="Price">{rm(r.amount)}</td>
                <td data-label="In stock">
                  {!hasStock(r) ? '—' : isLow(r) ? (
                    <span className="pill overdue">{r.meta.stock} · re-order</span>
                  ) : (
                    String(r.meta.stock)
                  )}
                </td>
                <td data-label="Status"><span className={`pill ${r.status}`}>{r.status}</span></td>
                {canEdit ? (
                  <td data-label="" className="act"><RowActions tab="inventory" record={toEditable(r)} /></td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  )
}
