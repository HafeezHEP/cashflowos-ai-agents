import Link from 'next/link'
import { COLOURS, FEW_LEFT, PRE_LAUNCH, priceFor, SELLER, type Country, type LwProduct, type Shape } from '@/lib/legere'
import { Stars, WishHeart } from './LegerePlus'
import { lwRates } from '@/lib/legere-rates'
import { HOME_LOOKS, langImage, lookSrc } from '@/lib/legere-looks'
import { LTEXT, type LAll, type LLang } from '@/lib/legere-text'

const GOLD = '#C8A87C'

/** A drawn product picture in the brand colours, until real photos are added. */
export function Cover({ shape, colour, label }: { shape: Shape; colour: string; label?: string }) {
  const c = COLOURS[colour]?.hex || '#8FA998'
  const bg = '#EFE9E0'
  const bra = (x: number, y: number, s: number) => (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M40 10 C 52 40, 60 52, 100 56 C 140 52, 148 40, 160 10 L 172 14 C 170 50, 168 70, 170 96 L 30 96 C 32 70, 30 50, 28 14 Z" fill={c} />
      <path d="M30 96 L170 96 L170 110 L30 110 Z" fill={c} opacity=".8" />
      <path d="M58 70 Q100 92 142 70" stroke="#fff" strokeOpacity=".35" strokeWidth="2" fill="none" />
    </g>
  )
  const leggings = (x: number, y: number, s: number) => (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M40 0 L160 0 L162 24 L150 200 L112 200 L100 60 L88 200 L50 200 L38 24 Z" fill={c} />
      <path d="M40 0 L160 0 L161 16 L39 16 Z" fill="#000" opacity=".12" />
    </g>
  )
  return (
    <svg className="lw-cover" viewBox="0 0 300 360" role="img" aria-label={label}>
      <rect width="300" height="360" fill={bg} />
      <circle cx="150" cy="170" r="118" fill="#fff" opacity=".55" />
      {shape === 'bra' && bra(50, 110, 1)}
      {shape === 'leggings' && leggings(50, 70, 1.05)}
      {shape === 'set' && (<>{bra(80, 40, 0.7)}{leggings(70, 130, 0.8)}</>)}
      {shape === 'mat' && (
        <g>
          <rect x="50" y="150" width="180" height="70" rx="10" fill={c} />
          <ellipse cx="230" cy="185" rx="26" ry="35" fill={c} />
          <ellipse cx="230" cy="185" rx="16" ry="23" fill="#fff" opacity=".35" />
          <rect x="120" y="150" width="24" height="70" fill={GOLD} opacity=".9" />
        </g>
      )}
      {shape === 'bottle' && (
        <g>
          <rect x="112" y="92" width="76" height="200" rx="26" fill={c} />
          <rect x="124" y="62" width="52" height="36" rx="8" fill={GOLD} />
          <rect x="140" y="48" width="20" height="18" rx="6" fill={GOLD} />
          <text x="150" y="200" textAnchor="middle" fontSize="10" letterSpacing="2" fill="#fff" fontFamily="Georgia, serif">LÉGÈRE</text>
        </g>
      )}
      {shape === 'tote' && (
        <g>
          <path d="M115 120 Q115 70 150 70 Q185 70 185 120" stroke="#CDBFAA" strokeWidth="8" fill="none" />
          <path d="M70 120 L230 120 L240 300 L60 300 Z" fill={c} />
          <text x="150" y="205" textAnchor="middle" fontSize="16" letterSpacing="3" fill={GOLD} fontFamily="Georgia, serif">LÉGÈRE WEAR</text>
          <text x="150" y="226" textAnchor="middle" fontSize="9" letterSpacing="2" fill={GOLD} fontFamily="Georgia, serif">House of REVA</text>
        </g>
      )}
      {shape === 'gift' && (
        <g>
          <rect x="172" y="92" width="58" height="150" rx="20" fill={COLOURS.steel.hex} />
          <rect x="182" y="70" width="38" height="26" rx="6" fill={GOLD} />
          <rect x="193" y="59" width="16" height="14" rx="5" fill={GOLD} />
          <text x="201" y="172" textAnchor="middle" fontSize="8" letterSpacing="1.5" fill="#fff" fontFamily="Georgia, serif">LÉGÈRE</text>
          <path d="M62 196 C 60 146, 88 122, 116 122 C 146 122, 162 148, 160 196 Z" fill={c} />
          <path d="M116 122 C 146 122, 162 148, 160 196 L 126 196 C 128 166, 126 140, 116 122 Z" fill="#fff" opacity=".35" />
          <path d="M62 192 C 90 184, 116 186, 128 196 C 104 200, 70 206, 38 214 C 36 204, 46 196, 62 192 Z" fill={c} />
          <path d="M62 192 C 90 184, 116 186, 128 196 C 104 200, 70 206, 38 214 C 36 204, 46 196, 62 192 Z" fill="#000" opacity=".12" />
          <circle cx="116" cy="122" r="4" fill={GOLD} />
          <rect x="56" y="232" width="176" height="54" rx="10" fill={COLOURS.peach.hex} />
          <ellipse cx="232" cy="259" rx="20" ry="27" fill={COLOURS.peach.hex} />
          <ellipse cx="232" cy="259" rx="12" ry="17" fill="#fff" opacity=".35" />
          <rect x="126" y="232" width="20" height="54" fill={GOLD} opacity=".9" />
        </g>
      )}
    </svg>
  )
}

export async function Price({ p, country, big }: { p: { idr: number; myr: number }; country: Country; big?: boolean }) {
  if (PRE_LAUNCH || !p.myr) return null // no price set yet: show none
  const { main, note } = priceFor(p, country, await lwRates())
  return (
    <span className={big ? 'lw-price lw-price-big' : 'lw-price'}>
      {main}{note && <small> · {note}</small>}
    </span>
  )
}

export function ProductCard({ p, lang, country, pre, comingText, rating }: { p: LwProduct; lang: LLang; country: Country; pre: string; comingText: string; rating?: { avg: number; count: number } }) {
  const t = LTEXT[lang]
  const total = Object.values(p.stock[SELLER[country]] || {}).reduce((a, n) => a + Math.max(0, Number(n) || 0), 0)
  const stockBadge = p.comingSoon || PRE_LAUNCH ? '' : total <= 0 ? t.sold_badge : total <= FEW_LEFT ? t.few_badge : ''
  return (
    <div className="lw-pcard-w">
    <Link href={`${pre}/shop/${p.slug}`} className="lw-pcard">
      <div className="lw-pcard-img">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {p.image ? <img src={langImage(p.image, lang)} alt={p.name[lang]} /> : <Cover shape={p.shape} colour={p.colours[0] || 'sage'} label={p.name[lang]} />}
        {p.comingSoon && <span className="lw-badge">{comingText}</span>}
        {stockBadge && <span className="lw-badge lw-badge-few">{stockBadge}</span>}
      </div>
      <div className="lw-pcard-b">
        <div className="lw-pcard-n">{p.name[lang]}</div>
        {rating && rating.count > 0 && <div className="lw-pcard-r"><Stars n={rating.avg} size={12} /> <span>({rating.count})</span></div>}
        <Price p={p} country={country} />
        {p.colours.length > 1 && (
          <span className="lw-dots" aria-hidden="true">
            {p.colours.map(k => <i key={k} style={{ background: COLOURS[k].hex }} />)}
          </span>
        )}
      </div>
    </Link>
    <WishHeart slug={p.slug} lang={lang} />
    </div>
  )
}

/** The coming OOTD Gym collection: four looks, and links to the lookbook and the waitlist. Not for sale yet. */
export function ComingCollection({ t, pre, lang }: { t: LAll; pre: string; lang: LLang }) {
  return (
    <div className="lw-coll">
      <Link href={`${pre}/ootd`} className="lw-coll-grid" aria-label={t.col_all}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {HOME_LOOKS.map(k => <img key={k} src={lookSrc(k, lang)} alt="" loading="lazy" />)}
      </Link>
      <div>
        <div className="lw-kicker">{t.col_k}</div>
        <h2 className="lw-h2"><em>Koleksi Légère</em><br />{t.col_t}</h2>
        <p className="lw-lead">{t.col_d}</p>
        <div className="lw-coll-btns">
          <Link href={`${pre}/ootd`} className="lw-btn">{t.col_all}</Link>
          <Link href={`${pre || '/'}#join`} className="lw-btn lw-btn-ghost">{t.col_cta}</Link>
        </div>
      </div>
    </div>
  )
}
