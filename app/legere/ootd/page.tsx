import Image from 'next/image'
import Link from 'next/link'
import { legereCtx } from '../ctx'
import { pageMeta } from '../meta'
import { lwLiveProducts } from '@/lib/legere-db'
import { HOME_LOOKS, LOOK_GROUPS, LOOKS, lookSrc, type LookGroup } from '@/lib/legere-looks'

export const dynamic = 'force-dynamic'
export const generateMetadata = () => pageMeta((t, lang) => ({ title: t.ootd_t, description: t.ootd_d, image: lookSrc(HOME_LOOKS[0], lang) }))

export default async function LegereOotd({ searchParams }: { searchParams: Promise<{ g?: string }> }) {
  const { lang, t, pre } = await legereCtx()
  const g = (await searchParams).g
  const group = (LOOK_GROUPS as readonly string[]).includes(g || '') ? (g as LookGroup) : null
  const bySlug = new Map((await lwLiveProducts()).map(p => [p.slug, p]))
  const looks = group ? LOOKS.filter(l => l.group === group) : LOOKS
  return (
    <section className="lw-page">
      <div className="lw-wrap">
        <div className="lw-center">
          <div className="lw-kicker">{t.ootd_k}</div>
          <h1 className="lw-h2">{t.ootd_t}</h1>
          <p className="lw-lead">{t.ootd_d}</p>
        </div>
        <nav className="lw-tabs" aria-label={t.ootd_t}>
          <Link href={`${pre}/ootd`} aria-current={!group ? 'page' : undefined}>{t.ootd_groups.all}</Link>
          {LOOK_GROUPS.map(x => (
            <Link key={x} href={`${pre}/ootd?g=${x}`} aria-current={group === x ? 'page' : undefined}>{t.ootd_groups[x]}</Link>
          ))}
        </nav>
        <div className="lw-looks">
          {looks.map(l => {
            const items = l.items.map(s => bySlug.get(s)).filter(p => !!p)
            return (
              <figure key={l.img} className="lw-look">
                <a href={lookSrc(l.img, lang)} target="_blank" rel="noopener">
                  {/* Every look is square, so the space is kept while it loads. */}
                  <Image src={lookSrc(l.img, lang)} alt={items.map(p => p.name[lang]).join(', ') || t.ootd_t} width={1600} height={1600} sizes="(max-width: 560px) 100vw, (max-width: 900px) 50vw, 360px" />
                </a>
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
