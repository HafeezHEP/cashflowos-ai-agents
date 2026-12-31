import Link from 'next/link'
import { liveProducts, type Product } from '@/lib/shop'
import { shopCtx } from './ctx'
import { Cover, pic, ProductCard } from './parts'
import { AUDIENCES, audienceOf, audienceText, type Audience } from './audience'
import { EnquiryForm } from './ShopClient'

export const dynamic = 'force-dynamic'

export default async function ShopHome() {
  const [{ lang, t, pre }, products] = await Promise.all([shopCtx(), liveProducts()])
  const freebie = products.find(p => p.price <= 0)
  const paid = products.filter(p => p !== freebie)

  const group = (a: Audience) => paid.filter(p => audienceOf(p) === a)
  const newest = (a: Audience, n: number) => group(a).sort((x, y) => y.id - x.id).slice(0, n)
  const money = newest('planners', 8)
  const rows: [string, Audience, Product[]][] = [
    [t.home_money, 'planners', money],
    [t.home_business, 'business', newest('business', 4)],
    [t.home_kids, 'kids', [...group('kids').slice(0, 2), ...group('teachers').slice(0, 2)]],
  ]

  return (
    <>
      <section className="s-hero">
        <div className="s-wrap s-hero-kits">
          <div>
            <h1>
              <span>{t.hero2_title_a}</span> <span className="s-goldtext">{t.hero2_title_b}</span>
            </h1>
            <p className="s-lead">{t.hero2_sub}</p>
            <div className="s-hero-btns">
              <Link href={`${pre}/products`} className="s-btn s-btn-gold">{t.hero_cta}</Link>
              <a href="#how" className="s-btn s-btn-line">{t.hero_cta2}</a>
            </div>
          </div>
          <div className="s-stack">
            {money.slice(0, 3).map(p => (
              <Link key={p.id} href={`${pre}/p/${p.slug}`}><Cover p={p} lang={lang} t={t} big sizes="(max-width: 900px) 52vw, 320px" /></Link>
            ))}
          </div>
        </div>
      </section>

      <div className="s-wrap s-finder">
        <nav className="s-filter" aria-label={t.nav_products}>
          {AUDIENCES.map(a => <Link key={a} href={`${pre}/products?a=${a}`}>{audienceText(a, t)[0]}</Link>)}
        </nav>
        <form className="s-search" action={`${pre}/products`} method="get" role="search">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
          <input name="q" type="search" placeholder={t.search_ph} aria-label={t.search_ph} autoComplete="off" />
          <button type="submit" className="s-btn s-btn-gold">{t.search_go}</button>
        </form>
      </div>

      {rows.map(([title, a, list]) => list.length > 0 && (
        <section key={a} className="s-wrap s-sec s-row">
          <div className="s-sec-h">
            <h2>{title}</h2>
            <Link href={`${pre}/products?a=${a}`} className="s-link">{t.view_all}</Link>
          </div>
          <div className="s-grid">{list.map(p => <ProductCard key={p.id} p={p} lang={lang} t={t} pre={pre} />)}</div>
        </section>
      ))}

      {freebie && (
        <section className="s-wrap s-sec-free">
          <Link href={`${pre}/p/${freebie.slug}`} className="s-free s-glass s-glow">
            {freebie.coverUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img {...pic(freebie.coverUrl, '(max-width: 700px) 120px, 460px')} loading="lazy" alt="" aria-hidden="true" />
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
