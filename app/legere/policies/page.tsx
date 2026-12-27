import Link from 'next/link'
import { legereCtx } from '../ctx'
import { pageMeta } from '../meta'
import { COMPANY } from '@/lib/legere'

export const dynamic = 'force-dynamic'
export const generateMetadata = () => pageMeta(t => ({ title: t.pol_t, description: t.pol_ship[0] }))

export default async function LegerePolicies() {
  const { t, pre } = await legereCtx()
  const block = (h: string, ps: string[], id?: string) => (
    <div className="lw-pol" id={id}>
      <h2>{h}</h2>
      {ps.map(p => <p key={p}>{p}</p>)}
    </div>
  )
  return (
    <section className="lw-page">
      <div className="lw-wrap lw-narrow">
        <h1 className="lw-h2">{t.pol_t}</h1>
        {block(t.pol_ship_t, t.pol_ship, 'shipping')}
        {block(t.pol_ret_t, t.pol_ret, 'returns')}
        {block(t.pol_studio_t, t.pol_studio, 'studio')}
        {block(t.pol_priv_t, t.privacy_body, 'privacy')}
        <div className="lw-pol" id="contact">
          <h2>{t.contact_t}</h2>
          <p>{t.co_brand} <b>{COMPANY.name}</b> ({COMPANY.ssm})</p>
          <p>{t.co_addr_l}: {COMPANY.address}</p>
          <p>{t.wa_l}: <a className="lw-link" href={`https://wa.me/${COMPANY.wa}`} target="_blank" rel="noopener noreferrer">{COMPANY.phone}</a></p>
          <p><Link href={`${pre}/terms`} className="lw-link">{t.terms_t}</Link></p>
        </div>
      </div>
    </section>
  )
}
