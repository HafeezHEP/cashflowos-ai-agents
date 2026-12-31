import { legereCtx } from './ctx'
import { pageMeta } from './meta'
import Link from 'next/link'
import { WaitlistForm } from './LegereClient'
import { ComingCollection, ProductCard } from './parts'
import { lwLiveProducts } from '@/lib/legere-db'

export const dynamic = 'force-dynamic'

export const generateMetadata = async () => ({
  ...await pageMeta(t => ({ title: t.hero_title, description: t.hero_sub, image: '/legere/home/share.jpg' })),
  title: 'Légère Wear — House of REVA',
})

/** A small sage sprig with a terracotta flower, after the brand pattern. */
function Sprig() {
  return (
    <svg className="lw-sprig" viewBox="0 0 120 24" aria-hidden="true">
      <path d="M4 12 H116" stroke="#C8A87C" strokeWidth="0.8" />
      <g fill="#8FA998">
        <ellipse cx="38" cy="8" rx="6" ry="2.6" transform="rotate(-25 38 8)" />
        <ellipse cx="38" cy="16" rx="6" ry="2.6" transform="rotate(25 38 16)" />
        <ellipse cx="82" cy="8" rx="6" ry="2.6" transform="rotate(25 82 8)" />
        <ellipse cx="82" cy="16" rx="6" ry="2.6" transform="rotate(-25 82 16)" />
      </g>
      <g fill="#E8B4A0">
        <circle cx="60" cy="7.5" r="3" /><circle cx="64.5" cy="12" r="3" /><circle cx="60" cy="16.5" r="3" /><circle cx="55.5" cy="12" r="3" />
      </g>
      <circle cx="60" cy="12" r="1.8" fill="#C8A87C" />
    </svg>
  )
}

export default async function LegereHome() {
  const { lang, t, pre, country } = await legereCtx()
  const featured = (await lwLiveProducts()).filter(p => p.featured).slice(0, 4)
  const spaces: [string, string, string][] = [[t.p1_t, t.p1_s, t.p1_d], [t.p2_t, t.p2_s, t.p2_d], [t.p3_t, t.p3_s, t.p3_d]]
  return (
    <>
      <section className="lw-hero">
        <div className="lw-wrap lw-hero-in">
          <div>
            <div className="lw-kicker">{t.soon}</div>
            <h1 className="lw-h1">{t.hero_title}</h1>
            <p className="lw-tag">{t.hero_tag}</p>
            <p className="lw-sub">{t.hero_sub}</p>
            <a href="#join" className="lw-btn lw-hero-join">{t.f_join}</a>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="lw-hero-ph" src="/legere/home/hero.jpg" alt="" width={1300} height={1188} fetchPriority="high" />
        </div>
      </section>

      <section className="lw-join">
        <div className="lw-wrap lw-join-in" id="join">
          <p className="lw-offer">{t.hero_offer}</p>
          <div className="lw-card"><WaitlistForm lang={lang} country={country} /></div>
        </div>
      </section>

      <section className="lw-name">
        <div className="lw-wrap lw-name-in">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="lw-emblem" src="/legere/emblem.png" alt="" aria-hidden="true" />
          <div>
            <div className="lw-kicker">{t.name_k}</div>
            <h2 className="lw-h2"><em>{t.name_t}</em></h2>
            <p>{t.name_d}</p>
            <p className="lw-quote">{t.name_q}</p>
          </div>
        </div>
      </section>

      {featured.length > 0 && (
        <section className="lw-home-shop">
          <div className="lw-wrap">
            <div className="lw-row-h">
              <h2 className="lw-h2">{t.home_shop_t}</h2>
              <Link href={`${pre}/shop`} className="lw-link">{t.home_shop_all} →</Link>
            </div>
            <div className="lw-pgrid">
              {featured.map(p => <ProductCard key={p.id} p={p} lang={lang} country={country} pre={pre} comingText={t.coming} />)}
            </div>
          </div>
        </section>
      )}

      <section className="lw-home-coll">
        <div className="lw-wrap"><ComingCollection t={t} pre={pre} /></div>
      </section>

      <section className="lw-gift">
        <div className="lw-wrap lw-gift-in">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/legere/home/gift-box.jpg" alt={t.det_items[1].t} width={900} height={796} loading="lazy" />
          <div>
            <div className="lw-kicker">{t.det_items[1].t}</div>
            <h2 className="lw-h2">{t.det_t}</h2>
            <p className="lw-lead">{t.det_items[1].d}</p>
            <p><Link href={`${pre}/about`} className="lw-link">{t.det_k} →</Link></p>
          </div>
        </div>
      </section>

      <section className="lw-spaces">
        <div className="lw-wrap">
          <div className="lw-center">
            <div className="lw-kicker">{t.spaces_k}</div>
            <h2 className="lw-h2">{t.spaces_t}</h2>
            <Sprig />
          </div>
          <div className="lw-grid3">
            {spaces.map(([h, sub, d], i) => (
              <Link key={h} href={i === 0 ? `${pre}/shop` : `${pre}/studio`} className={`lw-space lw-space-${i + 1}`}>
                <div className="lw-num">0{i + 1}</div>
                <h3>{h}</h3>
                <div className="lw-space-s">{sub}</div>
                <p>{d}</p>
                <span className="lw-space-go">{i === 0 ? t.nav_shop : t.nav_studio} →</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="lw-promise">
        <div className="lw-wrap lw-narrow lw-center">
          <div className="lw-kicker lw-kicker-light">{t.promise_k}</div>
          <p>{t.promise}</p>
        </div>
      </section>

      <section className="lw-faq">
        <div className="lw-wrap lw-narrow">
          <h2 className="lw-h2 lw-center">{t.faq_t}</h2>
          {t.faq.map(([q, a]) => (
            <details key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
          <p className="lw-center lw-faq-cta"><a href="#join" className="lw-btn lw-btn-ghost">{t.f_join}</a></p>
        </div>
      </section>
    </>
  )
}
