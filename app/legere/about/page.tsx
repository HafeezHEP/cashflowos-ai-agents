import Link from 'next/link'
import { legereCtx } from '../ctx'
import { pageMeta } from '../meta'
import { COMPANY } from '@/lib/legere'
import { DETAIL_IMGS, lookSrc } from '@/lib/legere-looks'

export const dynamic = 'force-dynamic'
export const generateMetadata = () => pageMeta(t => ({ title: t.about_t, description: t.about_p[0] }))

export default async function LegereAbout() {
  const { t, lang, pre } = await legereCtx()
  return (
    <section className="lw-page">
      <div className="lw-wrap lw-about">
        <div>
          <div className="lw-kicker">{t.about_k}</div>
          <h1 className="lw-h2">{t.about_t}</h1>
          {t.about_p.map(p => <p key={p}>{p}</p>)}
          <p className="lw-quote">{t.name_q}</p>
        </div>
        <aside className="lw-founder">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <div className="lw-poster">
            <img src="https://kvmbcalpbqjxyztjkgbv.supabase.co/storage/v1/object/public/shop-covers/legere/about-arch-20261222.jpg" alt="" aria-hidden="true" />
            <div className="lw-poster-t">Légère Wear</div>
            <div className="lw-poster-s">House of REVA</div>
          </div>
          <div className="lw-kicker">{t.founder_k}</div>
          <div className="lw-founder-n">{t.founder_n}</div>
          <p>{t.founder_d}</p>
          <p className="lw-small">{t.studio_city}</p>
          <a className="lw-link" href={`https://wa.me/${COMPANY.wa}`} target="_blank" rel="noopener noreferrer">{t.wa_l}: {COMPANY.phone}</a>
        </aside>
      </div>
      <div className="lw-wrap lw-det">
        <div className="lw-center">
          <div className="lw-kicker">{t.det_k}</div>
          <h2 className="lw-h2">{t.det_t}</h2>
          <p className="lw-lead">{t.det_d}</p>
        </div>
        <div className="lw-det-grid">
          {DETAIL_IMGS.map((k, i) => (
            <figure key={k} className={i === 0 ? 'lw-det-big' : undefined}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={lookSrc(k, lang)} alt={t.det_items[i]?.t || ''} loading="lazy" />
              <figcaption><b>{t.det_items[i]?.t}</b>{t.det_items[i]?.d}{i === 0 && <><br /><Link href={`${pre}/shop/full-gym-set`} className="lw-link">{t.det_set} →</Link></>}</figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  )
}
