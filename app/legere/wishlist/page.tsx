import { legereCtx } from '../ctx'
import { WishList, type WishItem } from '../LegerePlus'
import { lwLiveProducts } from '@/lib/legere-db'
import { COLOURS, PRE_LAUNCH } from '@/lib/legere'
import { langImage } from '@/lib/legere-looks'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Wishlist', robots: { index: false } }

// The saved pieces live in the shopper's browser; the page sends every live piece and shows the saved ones.
export default async function LegereWishlist() {
  const { lang, t, pre, country } = await legereCtx()
  const items: WishItem[] = (await lwLiveProducts()).map(p => ({
    id: p.id, slug: p.slug, href: `${pre}/shop/${p.slug}`, name: p.name[lang],
    img: p.image ? langImage(p.image, lang) : '', dots: p.colours.map(k => COLOURS[k]?.hex).filter(Boolean),
    coming: p.comingSoon || PRE_LAUNCH,
  }))
  return (
    <section className="lw-page">
      <div className="lw-wrap">
        <div className="lw-center lw-wish-h">
          <h1 className="lw-h2">{t.wish_t}</h1>
          <p className="lw-lead">{t.wish_d}</p>
        </div>
        <WishList items={items} lang={lang} country={country} shopHref={`${pre}/shop`} />
      </div>
    </section>
  )
}
