import { langImage } from '@/lib/legere-looks'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { legereCtx } from '../../ctx'
import { Cover, Price, ProductCard } from '../../parts'
import { MixPicker, ProductPicker } from '../../LegereClient'
import { lwLiveProducts, lwProductBySlug } from '@/lib/legere-db'
import { BRA_CHART, isAbroad, PRE_LAUNCH, SELLER } from '@/lib/legere'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const p = await lwProductBySlug((await params).slug)
  return { title: p ? p.name.en : 'Not found' }
}

export default async function LegereProduct({ params }: { params: Promise<{ slug: string }> }) {
  const { lang, t, pre, country } = await legereCtx()
  const p = await lwProductBySlug((await params).slug)
  if (!p) notFound()
  const all = await lwLiveProducts()
  const more = all.filter(x => x.id !== p.id).slice(0, 3)
  const piece = (id: number, name?: string) => { const x = all.find(y => y.id === id); return x ? { id, name: name || x.name[lang], colours: x.colours, sizes: x.sizes, stock: x.stock[SELLER[country]] || {} } : null }
  const tops = p.mix ? p.mix.tops.map(t => piece(t.id, t.name[lang])).filter(x => !!x) : []
  const bottom = p.mix ? piece(p.mix.bottom) : null
  return (
    <section className="lw-page">
      <div className="lw-wrap">
        <p className="lw-crumb"><Link href={`${pre}/shop`} className="lw-link">← {t.back_shop}</Link></p>
        <div className="lw-pd">
          <div className="lw-pd-img">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {p.image ? <img src={langImage(p.image, lang)} alt={p.name[lang]} /> : <Cover shape={p.shape} colour={p.colours[0] || 'sage'} label={p.name[lang]} />}
          </div>
          <div className="lw-pd-b">
            {p.comingSoon && <div className="lw-kicker">{t.coming}</div>}
            <h1 className="lw-h2 lw-pd-n">{p.name[lang]}</h1>
            <Price p={p} country={country} big />
            {isAbroad(country) && <p className="lw-small lw-muted">{t.sg_note} <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener">{t.rates_by}</a></p>}
            <p className="lw-pd-d">{p.desc[lang]}</p>
            {p.mix && bottom && tops.length ? <MixPicker lang={lang} country={country} productId={p.id} tops={tops} bottom={bottom} comingSoon={p.comingSoon || PRE_LAUNCH} bagHref={`${pre}/cart`} /> : <ProductPicker lang={lang} country={country} productId={p.id} colours={p.colours} sizes={p.sizes} comingSoon={p.comingSoon || PRE_LAUNCH} stock={p.stock[SELLER[country]] || {}} bagHref={`${pre}/cart`} />}
            <p className="lw-small lw-muted">
              {SELLER[country] === 'id' ? t.ship_from_id : t.ship_from_my} <Link href={`${pre}/policies`} className="lw-link">{t.ship_rates_t}</Link>
            </p>
            {p.details[lang].length > 0 && (
              <div className="lw-pd-x">
                <div className="lw-opt-l">{t.details_t}</div>
                <ul>{p.details[lang].map(d => <li key={d}>{d}</li>)}</ul>
              </div>
            )}
            {p.chart === 'bra' && (
              <div className="lw-pd-x">
                <div className="lw-opt-l">{t.chart_t}</div>
                <table className="lw-chart">
                  <thead><tr><th />{BRA_CHART.sizes.map(s => <th key={s}>{s}</th>)}</tr></thead>
                  <tbody>{BRA_CHART.rows.map((r, i) => <tr key={i}><th>{t.chart_rows[i]}</th>{r.map((v, j) => <td key={j}>{v}</td>)}</tr>)}</tbody>
                </table>
                <p className="lw-small lw-muted">{t.chart_note}</p>
              </div>
            )}
            {p.sample && <p className="lw-small lw-muted">{t.sample_note}</p>}
          </div>
        </div>
        {more.length > 0 && (
          <div className="lw-more">
            <div className="lw-pgrid lw-pgrid-3">
              {more.map(x => <ProductCard key={x.id} p={x} lang={lang} country={country} pre={pre} comingText={t.coming} />)}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
