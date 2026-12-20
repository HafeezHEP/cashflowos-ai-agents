import Link from 'next/link'
import { liveProducts } from '@/lib/shop'
import { shopCtx } from './ctx'
import { ProductCard } from './parts'
import { EnquiryForm } from './ShopClient'

export const dynamic = 'force-dynamic'

export default async function ShopHome() {
  const [{ lang, t, pre }, products] = await Promise.all([shopCtx(), liveProducts()])
  const freebie = products.find(p => p.price <= 0)
  const top = products.filter(p => p !== freebie).slice(0, 6)
  return (
    <>
      <section className="s-hero">
        <div className="s-wrap s-hero-in">
          <p className="s-kicker">{t.hero_kicker}</p>
          <h1>{t.hero_title}</h1>
          <p className="s-lead">{t.hero_sub}</p>
          <div className="s-hero-btns">
            <Link href={`${pre}/products`} className="s-btn s-btn-gold">{t.hero_cta}</Link>
            <a href="#how" className="s-btn s-btn-line">{t.hero_cta2}</a>
          </div>
        </div>
      </section>

      <section className="s-wrap s-sec">
        <div className="s-sec-h">
          <h2>{t.featured}</h2>
          {products.length > top.length && <Link href={`${pre}/products`} className="s-link">{t.view_all} →</Link>}
        </div>
        {top.length ? (
          <div className="s-grid">{top.map(p => <ProductCard key={p.id} p={p} lang={lang} t={t} pre={pre} />)}</div>
        ) : (
          <p className="s-empty">{t.empty}</p>
        )}
      </section>

      {freebie && (
        <section className="s-wrap s-sec">
          <Link href={`${pre}/p/${freebie.slug}`} className="s-free">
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

      <section className="s-wrap s-sec">
        <div className="s-founder">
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
              <div key={h} className="s-why-c">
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
            <li key={s}><span className="s-step-n">{i + 1}</span>{s}</li>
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
        <div className="s-ask-card">
          <h2>{t.ask_title}</h2>
          <p className="s-muted">{t.ask_sub}</p>
          <EnquiryForm lang={lang} />
        </div>
      </section>
    </>
  )
}
