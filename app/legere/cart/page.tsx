import { legereCtx } from '../ctx'
import { CartCheckout } from '../LegereClient'
import { MY_STATES, SELLER } from '@/lib/legere'
import { xenditReady, xenditTestMode } from '@/lib/xendit'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Bag' }

export default async function LegereCart() {
  const { lang, t, country } = await legereCtx()
  const side = SELLER[country]
  return (
    <section className="lw-page">
      <div className="lw-wrap">
        <h1 className="lw-h2 lw-center">{t.cart_t}</h1>
        <CartCheckout lang={lang} country={country} myStates={MY_STATES} testMode={xenditTestMode(side)} ready={xenditReady(side)} />
      </div>
    </section>
  )
}
