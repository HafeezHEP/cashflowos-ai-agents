import Link from 'next/link'
import { legereCtx } from './ctx'

export default async function LegereNotFound() {
  const { t, pre } = await legereCtx()
  return (
    <section className="lw-page">
      <div className="lw-wrap lw-narrow lw-center">
        <h1 className="lw-h2">{t.nf_t}</h1>
        <p className="lw-lead">{t.nf_d}</p>
        <p className="lw-faq-cta"><Link href={`${pre}/shop`} className="lw-btn">{t.nav_shop}</Link></p>
      </div>
    </section>
  )
}
