import Link from 'next/link'
import { cookies } from 'next/headers'
import { downloadToken, isRef, orderByRef, settleOrder } from '@/lib/shop'
import { shopCtx } from '../ctx'
import { AutoRefresh } from '../ShopClient'
import { PixelEvent } from '../Pixel'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Thank you', robots: { index: false } }

// ToyyibPay sends the buyer back here with ?order_id=<our ref>&status_id=…&billcode=…
// We never trust those numbers: settleOrder() asks ToyyibPay directly. The download
// button only shows in the browser that placed the order (it holds the order cookie);
// anyone else is told the link was emailed.
export default async function Thanks({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const [{ t, pre }, sp, jar] = await Promise.all([shopCtx(), searchParams, cookies()])
  const ref = sp.order_id || sp.o || ''
  const order = isRef(ref) ? await orderByRef(ref) : null

  if (!order) {
    return (
      <section className="s-wrap s-sec s-sec-top s-thanks">
        <div className="s-thanks-card">
          <h1>{t.thanks_missing_t}</h1>
          <p className="s-muted">{t.thanks_missing_d}</p>
          <Link href={`${pre}/products`} className="s-btn s-btn-line">{t.back}</Link>
        </div>
      </section>
    )
  }

  let status = order.status
  if (status === 'pending') status = (await settleOrder(order.ref, process.env.SHOP_URL?.trim() || 'https://shop.highendpoint.com')) ?? status
  const mine = jar.get('hep_order')?.value === order.ref

  return (
    <section className="s-wrap s-sec s-sec-top s-thanks">
      <div className="s-thanks-card">
        {status === 'paid' && (
          <>
            <div className="s-thanks-i" aria-hidden="true">✓</div>
            <h1>{t.thanks_paid_t}</h1>
            <p className="s-lead">{order.product}</p>
            <p className="s-muted">{mine ? t.thanks_paid_d : t.thanks_other_device}</p>
            {mine && <PixelEvent event="Purchase" eventID={order.ref} onceKey={`hep_px_${order.ref}`} data={{ content_ids: [String(order.productId)], content_name: order.product, content_type: 'product', num_items: 1, value: order.amount, currency: 'MYR' }} />}
            {mine && <a className="s-btn s-btn-gold" href={`/api/shop/file?o=${order.ref}&t=${downloadToken(order.ref)}`}>{t.download}</a>}
          </>
        )}
        {status === 'pending' && (
          <>
            <div className="s-thanks-i s-spin" aria-hidden="true">◌</div>
            <h1>{t.thanks_pending_t}</h1>
            <p className="s-muted">{t.thanks_pending_d}</p>
            <AutoRefresh />
          </>
        )}
        {status === 'failed' && (
          <>
            <div className="s-thanks-i s-bad" aria-hidden="true">!</div>
            <h1>{t.thanks_failed_t}</h1>
            <p className="s-muted">{t.thanks_failed_d}</p>
            <Link href={`${pre}/products`} className="s-btn s-btn-gold">{t.try_again}</Link>
          </>
        )}
        <p className="s-muted s-small">{t.order_no} {order.ref}</p>
      </div>
    </section>
  )
}
