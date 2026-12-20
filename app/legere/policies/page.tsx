import { legereCtx } from '../ctx'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Shipping & returns' }

export default async function LegerePolicies() {
  const { t } = await legereCtx()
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
      </div>
    </section>
  )
}
