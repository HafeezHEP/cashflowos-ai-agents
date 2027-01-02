import Link from 'next/link'
import { coverUrl, type Product } from '@/lib/shop'
import smallPics from '@/lib/small-pics.json'
import type { Lang, Text } from '@/lib/shop-text'

/** "Launch price until 31 Jan 2027" / "Harga pelancaran sehingga 31 Jan 2027". */
export const promoText = (until: string, lang: Lang) => {
  const d = new Date(`${until}T12:00:00+08:00`).toLocaleDateString(lang === 'ms' ? 'ms-MY' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kuala_Lumpur' })
  return lang === 'ms' ? `Harga pelancaran sehingga ${d}` : `Launch price until ${d}`
}

export const priceText = (n: number, t: Text) =>
  n <= 0 ? t.free : 'RM ' + n.toLocaleString('en-MY', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })

export const kindText = (k: Product['kind'], t: Text) =>
  ({ ebook: t.kind_ebook, template: t.kind_template, tool: t.kind_tool, bundle: t.kind_bundle })[k]

export const titleOf = (p: Product, lang: Lang) => (lang === 'ms' ? p.titleMs : p.title)
/** "Kit Jaga Gaji (Excel, Panduan)" → ["Kit Jaga Gaji", "Excel, Panduan"], so the name stays short and nothing is lost. */
export function splitTitle(title: string): [string, string] {
  const m = title.match(/^(.+?)\s(?:–\s(.+)|\((.+)\))$/)
  return m ? [m[1], m[2] ?? m[3]] : [title, '']
}
export const shortOf = (p: Product, lang: Lang) => (lang === 'ms' ? p.shortMs : p.short)

const SMALL = new Map(smallPics.map(path => [coverUrl(path), path]))

/** Smaller copies of a picture for <img>, made by scripts/small-pics.mjs: the browser picks one by `sizes`. None yet = the original. */
export const pic = (src: string, sizes: string) => {
  const path = SMALL.get(src)
  return path ? { srcSet: [640, 1200].map(w => `${coverUrl(`small/${w}/${path}.webp`)} ${w}w`).join(', '), sizes, src } : { src }
}

/** The uploaded cover, or a drawn one in the brand colours when there is none yet. */
export function Cover({ p, lang, t, big = false, sizes = big ? '(max-width: 900px) 92vw, 600px' : '(max-width: 900px) 46vw, 290px' }: { p: Product; lang: Lang; t: Text; big?: boolean; sizes?: string }) {
  if (p.coverUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className={`s-cover${big ? ' s-cover-big' : ''}`} {...pic(p.coverUrl, sizes)} alt={titleOf(p, lang)} loading={big ? 'eager' : 'lazy'} />
  }
  return (
    <div className={`s-cover s-cover-gen s-k-${p.kind}${big ? ' s-cover-big' : ''}`} aria-hidden="true">
      <span className="s-cg-kind">{kindText(p.kind, t)}</span>
      <span className="s-cg-title">{titleOf(p, lang)}</span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="s-cg-mark" src="/brand/hep-mark.png" alt="" />
    </div>
  )
}

export function ProductCard({ p, lang, t, pre }: { p: Product; lang: Lang; t: Text; pre: string }) {
  const [name, detail] = splitTitle(titleOf(p, lang))
  return (
    <Link href={`${pre}/p/${p.slug}`} className="s-card s-glow">
      <Cover p={p} lang={lang} t={t} />
      <div className="s-card-b">
        <h3>{name}</h3>
        {detail && <p className="s-detail">{detail}</p>}
        <p className="s-muted">{shortOf(p, lang)}</p>
        <div className="s-price-row">
          <span className="s-price">{priceText(p.price, t)}</span>
          {p.oldPrice && <s className="s-old">{priceText(p.oldPrice, t)}</s>}
          {p.promoUntil && <span className="s-promo-tag">{promoText(p.promoUntil, lang)}</span>}
          <span className="s-go">{t.view} →</span>
        </div>
      </div>
    </Link>
  )
}
