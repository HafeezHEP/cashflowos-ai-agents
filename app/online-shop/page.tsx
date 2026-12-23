import { requireTab } from '@/lib/auth'
import { can } from '@/lib/perms'
import { allProducts, payReady, recentOrders } from '@/lib/shop'
import { emailReady } from '@/lib/email'
import Stat from '@/app/_components/Stat'
import { ProductEditor, ResendButton, type EditProduct } from './ShopAdmin'
import './online-shop.css'

export const dynamic = 'force-dynamic'

const rm = (n: number) => 'RM ' + n.toLocaleString('en-MY', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })
const when = (iso: string) => new Date(iso).toLocaleString('en-MY', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kuala_Lumpur' })
const KIND: Record<string, string> = { ebook: 'E-book', template: 'Template', tool: 'Tool', bundle: 'Bundle' }

export default async function OnlineShop() {
  const user = await requireTab('online-shop')
  const canEdit = can(user, 'online-shop', 'edit')
  const [products, orders] = await Promise.all([allProducts(), recentOrders(40)])
  const paid = orders.filter(o => o.status === 'paid')
  const since = Date.now() - 30 * 86_400_000
  const paid30 = paid.filter(o => Date.parse(o.paidAt ?? o.created) >= since)
  const sold = new Map<number, number>()
  for (const o of paid) sold.set(o.productId, (sold.get(o.productId) ?? 0) + 1)

  const edit = (p: (typeof products)[number]): EditProduct => ({
    id: p.id, title: p.title, titleMs: p.titleMs === p.title ? '' : p.titleMs, kind: p.kind, price: p.normalPrice, oldPrice: p.listOldPrice, promo: p.promoUntil ? { price: p.promoPrice ?? 0, until: p.promoUntil } : null,
    short: p.short, shortMs: p.shortMs === p.short ? '' : p.shortMs, body: p.body, bodyMs: p.bodyMs === p.body ? '' : p.bodyMs,
    bullets: p.bullets.join('\n'), bulletsMs: p.bulletsMs.join('\n') === p.bullets.join('\n') ? '' : p.bulletsMs.join('\n'),
    live: p.live, featured: p.featured, coverUrl: p.coverUrl, fileName: p.hasFile ? p.fileName ?? 'file' : null,
  })

  return (
    <>
      <div className="ph-row">
        <h1 className="ph">Online Shop</h1>
        <div className="btnrow">
          <a className="btn ghost" href="https://shop.highendpoint.com" target="_blank" rel="noreferrer">Open shop ↗</a>
          {canEdit && <ProductEditor />}
        </div>
      </div>
      <p className="cap">
        Your digital products shop at <strong>shop.highendpoint.com</strong>. Add a product, upload its file, and switch it to <em>On sale</em>.
        Each sale lands in Cash In, pings you on Telegram, and the buyer gets the download link by email.
      </p>

      {(!payReady() || !emailReady()) && (
        <div className="os-warn">
          {!payReady() && <p>💳 <strong>Payments are not switched on yet.</strong> Buyers see &ldquo;Coming soon&rdquo; until your ToyyibPay or CHIP keys are added. Free products work already.</p>}
          {!emailReady() && <p>✉️ <strong>Email is not set up</strong>, so buyers only get their download on screen.</p>}
        </div>
      )}

      <div className="grid">
        <Stat label="Products on sale" value={products.filter(p => p.live).length} />
        <Stat label="Sales (30 days)" value={paid30.filter(o => o.amount > 0).length} />
        <Stat label="Revenue (30 days)" value={rm(paid30.reduce((a, o) => a + o.amount, 0))} />
        <Stat label="Free downloads (30 days)" value={paid30.filter(o => o.amount <= 0).length} />
      </div>

      <h2 className="os-h">Products</h2>
      {products.length ? (
        <div className="os-grid">
          {products.map(p => (
            <div key={p.id} className="os-card">
              {p.coverUrl
                // eslint-disable-next-line @next/next/no-img-element
                ? <img className="os-cover" src={p.coverUrl} alt="" />
                : <div className="os-cover os-cover-gen"><span>{p.title}</span></div>}
              <div className="os-body">
                <div className="os-tags">
                  <span className={`pill ${p.live ? 'paid' : 'draft'}`}>{p.live ? 'On sale' : 'Draft'}</span>
                  <span className="pill">{KIND[p.kind]}</span>
                  {p.featured && <span className="pill">★ Featured</span>}
                  {p.sample && <span className="pill">Sample</span>}
                </div>
                <strong className="os-title">{p.title}</strong>
                <span className="os-price">{p.price > 0 ? rm(p.price) : 'Free'}{p.oldPrice ? <s> {rm(p.oldPrice)}</s> : null}</span>
                {p.promoUntil && <span className="muted small">Launch price until {p.promoUntil}</span>}
                <span className="muted small">{sold.get(p.id) ?? 0} sold · {p.hasFile ? `📎 ${p.fileName ?? 'file'}` : '⚠️ no file yet'}</span>
                <div className="os-actions">
                  {canEdit && <ProductEditor product={edit(p)} />}
                  {p.live && <a className="linkbtn" href={`/shop/p/${p.slug}`} target="_blank" rel="noreferrer">View ↗</a>}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="empty">No products yet. Click <strong>Add product</strong> to put your first one in the shop.</p>
      )}

      <h2 className="os-h">Recent orders</h2>
      {orders.length ? (
        <div style={{ overflowX: 'auto' }}>
          <table className="tbl">
            <thead><tr><th>When</th><th>Order</th><th>Product</th><th>Buyer</th><th>Amount</th><th>Status</th><th>Downloads</th>{canEdit && <th />}</tr></thead>
            <tbody>
              {orders.map(o => (
                <tr key={o.id}>
                  <td className="nowrap">{when(o.paidAt ?? o.created)}</td>
                  <td className="nowrap small">{o.ref}</td>
                  <td>{o.product}</td>
                  <td>{o.name}<br /><span className="muted small">{o.email}</span></td>
                  <td className="nowrap">{o.amount > 0 ? rm(o.amount) : 'Free'}</td>
                  <td><span className={`pill ${o.status}`}>{o.status === 'pending' ? 'Not paid yet' : o.status}</span></td>
                  <td>{o.status === 'paid' ? o.downloads : '—'}</td>
                  {canEdit && <td>{o.status === 'paid' && <ResendButton refNo={o.ref} />}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="empty">No orders yet. They show here as soon as someone checks out.</p>
      )}
    </>
  )
}
