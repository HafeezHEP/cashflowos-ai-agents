import { langImage, lookPhoto, LOOKS, TURN, turnSrc } from '@/lib/legere-looks'
import { attrsOf, SUPPORTS } from '@/lib/legere-attrs'
import { Stars, TurnView, WishHeart } from '../../LegerePlus'
import { lwProductReviews } from '@/lib/legere-reviews'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { legereCtx } from '../../ctx'
import { pageMeta } from '../../meta'
import { Cover, Price, ProductCard } from '../../parts'
import { MixPicker, ProductPicker } from '../../LegereClient'
import { lwLiveProducts, lwProductBySlug } from '@/lib/legere-db'
import { BRA_CHART, isAbroad, PRE_LAUNCH, SELLER } from '@/lib/legere'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const p = await lwProductBySlug((await params).slug)
  if (!p) return { title: '404' }
  return pageMeta((_, lang) => ({ title: p.name[lang], description: p.desc[lang], image: p.image && langImage(p.image, lang) }))
}

export default async function LegereProduct({ params }: { params: Promise<{ slug: string }> }) {
  const { lang, t, pre, country } = await legereCtx()
  const p = await lwProductBySlug((await params).slug)
  if (!p) notFound()
  const [all, rv] = await Promise.all([lwLiveProducts(), lwProductReviews(p.id)])
  const a = attrsOf(p.slug)
  const turn = TURN[p.slug]
  const views = turn ? [...(turn.all && p.image ? [{ k: 'all' as const, src: langImage(p.image, lang) }] : []), ...turn.sides.map(k => ({ k, src: turnSrc(turn.file, k) }))] : null
  // Complete the look: pieces worn with this one in the OOTD lookbook (live ones only).
  const looks = LOOKS.filter(l => l.items.includes(p.slug))
  const withSlugs = [...new Set(looks.flatMap(l => l.items))].filter(s => s !== p.slug)
  const ctl = withSlugs.map(s => all.find(x => x.slug === s)).filter((x): x is NonNullable<typeof x> => !!x).slice(0, 4)
  const more = all.filter(x => x.id !== p.id && !ctl.some(c => c.id === x.id)).slice(0, 3)
  const piece = (id: number, name?: string) => { const x = all.find(y => y.id === id); return x ? { id, name: name || x.name[lang], colours: x.colours, sizes: x.sizes, stock: x.stock[SELLER[country]] || {} } : null }
  const tops = p.mix ? p.mix.tops.map(t => piece(t.id, t.name[lang])).filter(x => !!x) : []
  const bottom = p.mix ? piece(p.mix.bottom) : null
  const mixPics = p.mix ? [...p.mix.tops.map(x => x.id), p.mix.bottom].map(id => all.find(y => y.id === id)).filter(x => !!x?.image) : []
  return (
    <section className="lw-page">
      <div className="lw-wrap">
        <p className="lw-crumb"><Link href={`${pre}/shop`} className="lw-link">← {t.back_shop}</Link></p>
        <div className="lw-pd">
          {views ? <TurnView views={views} name={p.name[lang]} lang={lang} /> : (
            <div>
              <div className="lw-pd-img">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {p.image ? <img src={langImage(p.image, lang)} alt={p.name[lang]} /> : <Cover shape={p.shape} colour={p.colours[0] || 'sage'} label={p.name[lang]} />}
              </div>
              {mixPics.length > 0 && (
                <div className="lw-mix-ph">
                  <p>{t.mix_shown}</p>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <div>{mixPics.map(x => <Link key={x!.id} href={`${pre}/shop/${x!.slug}`}><img src={langImage(x!.image!, lang)} alt="" loading="lazy" />{x!.name[lang]}</Link>)}</div>
                </div>
              )}
            </div>
          )}
          <div className="lw-pd-b">
            {p.comingSoon && <div className="lw-kicker">{t.coming}</div>}
            <h1 className="lw-h2 lw-pd-n">{p.name[lang]}</h1>
            {rv.count > 0 && <a href="#reviews" className="lw-pd-r"><Stars n={rv.avg} /> <span>{rv.avg.toFixed(1)} · {(rv.count === 1 ? t.rv_one : t.rv_count.replace('{n}', String(rv.count)))}</span></a>}
            <WishHeart slug={p.slug} lang={lang} big />
            <Price p={p} country={country} big />
            {!PRE_LAUNCH && !p.comingSoon && (p.kind === 'top' || p.kind === 'bottom') && <p className="lw-sethint">✦ {t.set_hint}</p>}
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
            {(a.fit || a.support || a.cover?.length) && (
              <div className="lw-pd-x">
                <div className="lw-opt-l">{t.fit_t}</div>
                {a.cover?.length ? <div className="lw-chips">{a.cover.map(c => <span key={c} className="lw-chip">{t.cover[c]}</span>)}</div> : null}
                {a.fit && <p className="lw-small"><b>{t.fit_name[a.fit]}.</b> {t.fit[a.fit]}</p>}
                {a.support && (
                  <div className="lw-sup">
                    <span className="lw-small"><b>{t.sup_t}:</b> {t.sup[a.support]}</span>
                    <span className="lw-sup-bar" aria-hidden="true">{SUPPORTS.map((x, i) => <i key={x} className={i <= SUPPORTS.indexOf(a.support!) ? 'on' : ''} />)}</span>
                    <span className="lw-small lw-muted">{t.sup_d[a.support]}</span>
                  </div>
                )}
                <p className="lw-small"><Link href={`${pre}/help`} className="lw-link">{t.hg_t} →</Link></p>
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
            {a.care && (
              <div className="lw-pd-x">
                <div className="lw-opt-l">{t.care_t}</div>
                <ul>{t.care[a.care].map(d => <li key={d}>{d}</li>)}</ul>
              </div>
            )}
            {p.sample && <p className="lw-small lw-muted">{t.sample_note}</p>}
          </div>
        </div>
        {rv.count > 0 && (
          <div className="lw-rvs" id="reviews">
            <div className="lw-rvs-h">
              <h2 className="lw-h2">{t.rv_list_t}</h2>
              <span><Stars n={rv.avg} size={18} /> <b>{rv.avg.toFixed(1)}</b> · {(rv.count === 1 ? t.rv_one : t.rv_count.replace('{n}', String(rv.count)))}</span>
            </div>
            <div className="lw-rvs-list">
              {rv.list.map(r => (
                <div key={r.id} className="lw-rv">
                  <div className="lw-rv-top"><Stars n={r.stars} /><span className="lw-small lw-muted">{r.name}{r.size ? ` · ${t.rv_size} ${r.size}` : ''} · ✓ {t.rv_verified}</span></div>
                  {r.text && <p>{r.text}</p>}
                  {r.photos.length > 0 && <div className="lw-rv-ph">{r.photos.map(u => <a key={u} href={u} target="_blank" rel="noopener">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={u} alt="" loading="lazy" /></a>)}</div>}
                </div>
              ))}
            </div>
          </div>
        )}
        {ctl.length > 0 && (
          <div className="lw-ctl">
            <div className="lw-ctl-h">
              <div>
                <h2 className="lw-h2">{t.ctl_t}</h2>
                <p className="lw-small lw-muted">{t.ctl_d}</p>
              </div>
              <Link href={`${pre}/ootd`} className="lw-ctl-look">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={lookPhoto(looks[0].img)} alt="" loading="lazy" />
                <span className="lw-link">{t.ctl_see} →</span>
              </Link>
            </div>
            <div className="lw-pgrid lw-pgrid-4">
              {ctl.map(x => <ProductCard key={x.id} p={x} lang={lang} country={country} pre={pre} comingText={t.coming} />)}
            </div>
          </div>
        )}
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
