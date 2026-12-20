import Link from 'next/link'
import type { Product } from '@/lib/shop'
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
export const shortOf = (p: Product, lang: Lang) => (lang === 'ms' ? p.shortMs : p.short)

/** The uploaded cover, or a drawn one in the brand colours when there is none yet. */
export function Cover({ p, lang, t, big = false }: { p: Product; lang: Lang; t: Text; big?: boolean }) {
  if (p.coverUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className={`s-cover${big ? ' s-cover-big' : ''}`} src={p.coverUrl} alt={titleOf(p, lang)} />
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
  return (
    <Link href={`${pre}/p/${p.slug}`} className="s-card s-glow">
      <Cover p={p} lang={lang} t={t} />
      <div className="s-card-b">
        <span className="s-chip">{kindText(p.kind, t)}</span>
        <h3>{titleOf(p, lang)}</h3>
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

/** Gold line icons for the audience cards (drawn, so they stay sharp and load instantly). */
export function AudienceIcon({ a }: { a: 'teachers' | 'kids' | 'planners' | 'bundles' }) {
  const id = `g-${a}`
  const paths: Record<string, React.ReactNode> = {
    teachers: (<><rect x="8" y="12" width="48" height="32" rx="4" /><path d="M16 22h20M16 30h28M16 38h12" /><path d="M24 44l-6 10M40 44l6 10" /><circle cx="48" cy="22" r="3" /></>),
    kids: (<><path d="M20 20h24l3 30a6 6 0 0 1-6 6H23a6 6 0 0 1-6-6z" /><path d="M18 20h28" /><path d="M24 14h16v6H24z" /><circle cx="32" cy="38" r="7" /><path d="M32 34v8M29.5 36h4a2 2 0 0 1 0 4h-3" /></>),
    planners: (<><rect x="12" y="8" width="40" height="48" rx="4" /><path d="M20 8v48" /><path d="M26 44l7-9 6 5 8-12" /><path d="M26 18h18M26 24h12" /></>),
    bundles: (<><rect x="10" y="26" width="44" height="28" rx="3" /><path d="M8 18h48v8H8z" /><path d="M32 18v36" /><path d="M32 18c-4-8-14-8-12-2 1 3 7 2 12 2zM32 18c4-8 14-8 12-2-1 3-7 2-12 2z" /></>),
  }
  return (
    <svg className="s-aud-ic" viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F6E3A1" /><stop offset=".55" stopColor="#E3C46B" /><stop offset="1" stopColor="#9C7A26" />
        </linearGradient>
      </defs>
      <g fill="none" stroke={`url(#${id})`} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">{paths[a]}</g>
    </svg>
  )
}
