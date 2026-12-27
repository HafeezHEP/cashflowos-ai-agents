import { legereCtx } from '../ctx'
import { CartCheckout } from '../LegereClient'
import { redirect } from 'next/navigation'
import { MY_STATES, PRE_LAUNCH, SELLER } from '@/lib/legere'
import { payAccount, xenditReady, xenditTestMode } from '@/lib/xendit'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Bag' }

export default async function LegereCart() {
  const { lang, t, country, pre } = await legereCtx()
  if (PRE_LAUNCH) redirect(`${pre}/shop`)
  const side = payAccount(SELLER[country])
  return (
    <section className="lw-page">
      <div className="lw-wrap">
        <h1 className="lw-h2 lw-center">{t.cart_t}</h1>
        <CartCheckout lang={lang} country={country} myStates={MY_STATES} testMode={xenditTestMode(side)} ready={xenditReady(side)} accountHref={`${pre}/account`} />
      </div>
    </section>
  )
}
