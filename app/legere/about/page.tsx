import { legereCtx } from '../ctx'
import { COMPANY } from '@/lib/legere'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'About' }

export default async function LegereAbout() {
  const { t } = await legereCtx()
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
    </section>
  )
}
