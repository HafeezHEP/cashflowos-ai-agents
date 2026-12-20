import Link from 'next/link'
import { cookies } from 'next/headers'
import { legereCtx } from '../ctx'
import { AutoRefresh, ClearCart } from '../LegereClient'
import { isRefLW } from '@/lib/legere'
import { payableByRef, settleLw } from '@/lib/legere-orders'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Thank you' }

export default async function LegereThanks({ searchParams }: { searchParams: Promise<{ ref?: string }> }) {
  const { t, pre } = await legereCtx()
  const ref = (await searchParams).ref
  const mine = isRefLW(ref) && (await cookies()).get('lw_order')?.value === ref
  const status = mine ? await settleLw(ref) : null
  const row = mine ? await payableByRef(ref) : null
  const booking = row?.category === 'lw_booking'
  return (
    <section className="lw-page">
      <div className="lw-wrap lw-narrow lw-center">
        {status === 'paid' ? (
          <>
            {!booking && <ClearCart />}
            <div className="lw-kicker">{ref}</div>
            <h1 className="lw-h2">{t.thanks_paid_t}</h1>
            <p className="lw-lead">{booking ? t.thanks_booked_d : t.thanks_paid_d}</p>
            <p className="lw-tag">Some weights aren&apos;t on the bar.</p>
          </>
        ) : status === 'pending' ? (
          <>
            <AutoRefresh />
            <h1 className="lw-h2">{t.thanks_wait_t}</h1>
            <p className="lw-lead">{t.thanks_wait_d}</p>
          </>
        ) : status ? (
          <>
            <h1 className="lw-h2">{t.thanks_failed_t}</h1>
            <p className="lw-lead">{t.thanks_failed_d}</p>
            <p><Link href={`${pre}/${booking ? 'studio' : 'cart'}`} className="lw-btn">{booking ? t.nav_studio : t.view_bag}</Link></p>
          </>
        ) : (
          <>
            <h1 className="lw-h2">{t.thanks_paid_t}</h1>
            <p className="lw-lead">{t.rc_order}</p>
          </>
        )}
        <p><Link href={`${pre}/shop`} className="lw-link">← {t.back_shop}</Link></p>
      </div>
    </section>
  )
}
