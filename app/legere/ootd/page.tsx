import Image from 'next/image'
import Link from 'next/link'
import { legereCtx } from '../ctx'
import { pageMeta } from '../meta'
import { lwLiveProducts } from '@/lib/legere-db'
import { lookPhoto, LOOKS } from '@/lib/legere-looks'

export const dynamic = 'force-dynamic'
export const generateMetadata = () => pageMeta(t => ({ title: t.ootd_t, description: t.ootd_d }))

export default async function LegereOotd() {
  const { lang, t, pre } = await legereCtx()
  const bySlug = new Map((await lwLiveProducts()).map(p => [p.slug, p]))
  return (
    <section className="lw-page">
      <div className="lw-wrap">
        <div className="lw-center">
          <div className="lw-kicker">{t.ootd_k}</div>
          <h1 className="lw-h2">{t.ootd_t}</h1>
          <p className="lw-lead">{t.ootd_d}</p>
        </div>
        <div className="lw-looks">
          {LOOKS.map(l => {
            const items = l.items.map(s => bySlug.get(s)).filter(p => !!p)
            return (
              <figure key={l.img} className="lw-look">
                <Image src={lookPhoto(l.img)} alt={items.map(p => p.name[lang]).join(', ') || t.ootd_t} width={960} height={1280} sizes="(max-width: 560px) 100vw, (max-width: 900px) 50vw, 360px" />
                {items.length > 0 && (
                  <figcaption>
                    <span className="lw-look-in">{t.ootd_in}</span>
                    {items.map(p => <Link key={p.slug} href={`${pre}/shop/${p.slug}`}>{p.name[lang]}</Link>)}
                  </figcaption>
                )}
              </figure>
            )
          })}
        </div>
        <div className="lw-band">
          <div>
            <div className="lw-band-t">{t.ootd_cta_t}</div>
            <p>{t.ootd_cta_d}</p>
          </div>
          <Link href={`${pre || '/'}#join`} className="lw-btn">{t.f_join}</Link>
        </div>
      </div>
    </section>
  )
}
