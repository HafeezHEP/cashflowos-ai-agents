import Link from 'next/link'
import { legereCtx } from '../ctx'
import { pageMeta } from '../meta'
import { COMPANY } from '@/lib/legere'

export const dynamic = 'force-dynamic'
export const generateMetadata = () => pageMeta(t => ({ title: t.terms_t, description: t.terms_body[0] }))

export default async function LegereTerms() {
  const { t, pre } = await legereCtx()
  return (
    <section className="lw-page">
      <div className="lw-wrap lw-narrow">
        <h1 className="lw-h2">{t.terms_t}</h1>
        <div className="lw-pol">
          {t.terms_body.map(p => <p key={p}>{p}</p>)}
          <p><Link href={`${pre}/policies`} className="lw-link">{t.pol_t}</Link></p>
        </div>
        <div className="lw-pol" id="contact">
          <h2>{t.contact_t}</h2>
          <p>{t.co_brand} <b>{COMPANY.name}</b> ({COMPANY.ssm})</p>
          <p>{t.co_addr_l}: {COMPANY.address}</p>
          <p>{t.wa_l}: <a className="lw-link" href={`https://wa.me/${COMPANY.wa}`} target="_blank" rel="noopener noreferrer">{COMPANY.phone}</a></p>
        </div>
      </div>
    </section>
  )
}
