import Link from 'next/link'
import { liveProducts, type Product } from '@/lib/shop'
import { shopCtx } from './ctx'
import { AudienceIcon, kindText, priceText, ProductCard, titleOf } from './parts'
import { AUDIENCES, audienceOf, audienceText, inAudience } from './audience'
import { EnquiryForm } from './ShopClient'
import { Hero3D } from './Hero3D'

export const dynamic = 'force-dynamic'

export default async function ShopHome() {
  const [{ lang, t, pre }, products] = await Promise.all([shopCtx(), liveProducts()])
  const freebie = products.find(p => p.price <= 0)
  const paid = products.filter(p => p !== freebie)

  // One spotlight per group: its featured product first, otherwise its first product.
  const spot = (['teachers', 'kids', 'planners'] as const)
    .map(a => paid.find(p => audienceOf(p) === a && p.featured) ?? paid.find(p => audienceOf(p) === a))
    .filter((p): p is Product => !!p)
  const more = paid.filter(p => !spot.includes(p)).slice(0, 6)

  // Stats bar: real numbers, counted live from the shop.
  const stats: [string, string, string][] = [
    ['products', String(products.length), t.st_products],
    ['classroom', String(products.filter(p => audienceOf(p) === 'teachers').length), t.st_classroom],
    ['lang', t.st_lang_v, t.st_lang],
    ['instant', t.st_instant_v, t.st_instant],
  ]

  return (
    <>
      <section className="s-hero s-hero2">
        <Hero3D />
        <div className="s-wrap s-hero2-in">
          <p className="s-pill">{t.hero2_kicker}</p>
          <h1>
            <span>{t.hero2_title_a}</span>
            <span className="s-goldtext">{t.hero2_title_b}</span>
          </h1>
          <p className="s-lead">{t.hero2_sub}</p>
          <div className="s-hero-btns">
            <Link href={`${pre}/products`} className="s-btn s-btn-gold">{t.hero_cta} →</Link>
            <a href="#how" className="s-btn s-btn-line">{t.hero_cta2}</a>
          </div>
          <form className="s-search" action={`${pre}/products`} method="get" role="search">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
            <input name="q" type="search" placeholder={t.search_ph} aria-label={t.search_ph} autoComplete="off" />
            <button type="submit" className="s-btn s-btn-gold">{t.search_go}</button>
          </form>
        </div>
      </section>

      <section className="s-wrap s-sec">
        <div className="s-sec-h">
          <div>
            <p className="s-kicker">HEP</p>
            <h2>{t.aud_title}</h2>
          </div>
          <p className="s-muted s-sec-note">{t.aud_sub}</p>
        </div>
        <div className="s-aud">
          {AUDIENCES.map(a => {
            const [name, desc] = audienceText(a, t)
            const n = products.filter(p => inAudience(p, a)).length
            return (
              <Link key={a} href={`${pre}/products?a=${a}`} className="s-aud-c s-glass s-glow">
                <AudienceIcon a={a} />
                <h3>{name}</h3>
                <p className="s-muted">{desc}</p>
                <span className="s-aud-f"><span>{n} {t.items}</span><span className="s-arrow" aria-hidden="true">→</span></span>
              </Link>
            )
          })}
        </div>
      </section>

      <section className="s-wrap">
        <div className="s-stats s-glass">
          {stats.map(([k, v, l]) => (
            <div key={k} className="s-stat">
              <StatIcon k={k} />
              <div><b>{v}</b><span>{l}</span></div>
            </div>
          ))}
        </div>
      </section>

      {spot.length > 0 && (
        <section className="s-wrap s-sec">
          <div className="s-sec-h">
            <div>
              <p className="s-kicker">{t.spot_kicker}</p>
              <h2>{t.spot_title}</h2>
            </div>
            <Link href={`${pre}/products`} className="s-btn s-btn-line s-btn-sm">{t.view_all} →</Link>
          </div>
          <div className="s-spot">
            {spot.map(p => (
              <Link key={p.id} href={`${pre}/p/${p.slug}`} className="s-spot-c s-glow">
                {p.coverUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.coverUrl} alt="" aria-hidden="true" loading="lazy" />
                )}
                <div className="s-spot-b">
                  <span className="s-chip">{kindText(p.kind, t)}</span>
                  <h3>{titleOf(p, lang)}</h3>
                  <span className="s-price-row">
                    <span className="s-price">{priceText(p.price, t)}</span>
                    {p.oldPrice && <s className="s-old">{priceText(p.oldPrice, t)}</s>}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {freebie && (
        <section className="s-wrap s-sec s-sec-tight">
          <Link href={`${pre}/p/${freebie.slug}`} className="s-free s-glass s-glow">
            {freebie.coverUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={freebie.coverUrl} alt="" aria-hidden="true" />
            )}
            <div>
              <p className="s-kicker">{t.free_kicker}</p>
              <h2>{t.free_title}</h2>
              <p className="s-muted">{t.free_sub}</p>
              <span className="s-btn s-btn-gold">{t.free_cta} →</span>
            </div>
          </Link>
        </section>
      )}

      {more.length > 0 && (
        <section className="s-wrap s-sec">
          <div className="s-sec-h">
            <h2>{t.more_title}</h2>
            <Link href={`${pre}/products`} className="s-link">{t.view_all} →</Link>
          </div>
          <div className="s-grid">{more.map(p => <ProductCard key={p.id} p={p} lang={lang} t={t} pre={pre} />)}</div>
        </section>
      )}

      <section className="s-wrap s-sec">
        <div className="s-founder s-glass">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/hep-mark.png" alt="" aria-hidden="true" />
          <div>
            <h2>{t.founder_title}</h2>
            <p>{t.founder_p1}</p>
            <p>{t.founder_p2}</p>
            <p className="s-muted">— {t.founder_sign}</p>
          </div>
        </div>
      </section>

      <section id="why" className="s-band">
        <div className="s-wrap s-sec">
          <h2>{t.why_title}</h2>
          <div className="s-why">
            {[['⚡', t.why1_t, t.why1_d], ['🔒', t.why2_t, t.why2_d], ['✦', t.why3_t, t.why3_d]].map(([i, h, d]) => (
              <div key={h} className="s-why-c s-glass s-glow">
                <span className="s-why-i" aria-hidden="true">{i}</span>
                <h3>{h}</h3>
                <p className="s-muted">{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="how" className="s-wrap s-sec">
        <h2>{t.how_title}</h2>
        <ol className="s-steps">
          {[t.how1, t.how2, t.how3].map((s, i) => (
            <li key={s} className="s-glass"><span className="s-step-n">{i + 1}</span>{s}</li>
          ))}
        </ol>
      </section>

      <section id="faq" className="s-wrap s-sec s-two">
        <div>
          <h2>{t.faq_title}</h2>
          <div className="s-faq">
            {t.faq.map(([q, a]) => (
              <details key={q}>
                <summary>{q}</summary>
                <p className="s-muted">{a}</p>
              </details>
            ))}
          </div>
        </div>
        <div className="s-ask-card s-glass">
          <h2>{t.ask_title}</h2>
          <p className="s-muted">{t.ask_sub}</p>
          <EnquiryForm lang={lang} />
        </div>
      </section>
    </>
  )
}

function StatIcon({ k }: { k: string }) {
  const d: Record<string, React.ReactNode> = {
    products: <><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></>,
    classroom: <><rect x="3" y="5" width="18" height="12" rx="2" /><path d="M7 21l2-4M17 21l-2-4M7 9h7M7 13h10" /></>,
    lang: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" /></>,
    instant: <path d="M13 2L5 13h6l-1 9 8-11h-6z" />,
  }
  return (
    <span className="s-stat-i" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{d[k]}</svg>
    </span>
  )
}
