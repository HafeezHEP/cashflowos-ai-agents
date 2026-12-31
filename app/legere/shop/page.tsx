import { lwReviewStats } from '@/lib/legere-reviews'
import Link from 'next/link'
import { legereCtx } from '../ctx'
import { pageMeta } from '../meta'
import { ComingCollection, ProductCard } from '../parts'
import { lwLiveProducts } from '@/lib/legere-db'
import { COLOURS, KINDS, type Kind } from '@/lib/legere'
import { attrsOf, COVERS, SUPPORTS, type Cover, type Support } from '@/lib/legere-attrs'

export const dynamic = 'force-dynamic'
export const generateMetadata = () => pageMeta(t => ({ title: t.nav_shop, description: t.shop_d }))

type SP = { k?: string; q?: string; sz?: string; c?: string; cv?: string; sp?: string }
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

export default async function LegereShop({ searchParams }: { searchParams: Promise<SP> }) {
  const { lang, t, pre, country } = await legereCtx()
  const sp = await searchParams
  const kind = (KINDS as readonly string[]).includes(sp.k || '') ? (sp.k as Kind) : null
  const q = (sp.q || '').trim().slice(0, 60)
  const [all, ratings] = await Promise.all([lwLiveProducts(), lwReviewStats()])
  const sizes = ['S', 'M', 'L', 'XL'].filter(s => all.some(p => p.sizes.includes(s)))
  const size = sizes.includes(sp.sz || '') ? sp.sz! : ''
  const colours = Object.keys(COLOURS).filter(k => all.some(p => p.colours.includes(k)))
  const colour = colours.includes(sp.c || '') ? sp.c! : ''
  const covers = COVERS.filter(c => all.some(p => attrsOf(p.slug).cover?.includes(c)))
  const cover = (covers as readonly string[]).includes(sp.cv || '') ? (sp.cv as Cover) : ''
  const supports = SUPPORTS.filter(s => all.some(p => attrsOf(p.slug).support === s))
  const support = (supports as string[]).includes(sp.sp || '') ? (sp.sp as Support) : ''

  const words = norm(q).split(/\s+/).filter(Boolean)
  const items = all.filter(p => {
    if (kind && p.kind !== kind) return false
    if (size && !p.sizes.includes(size)) return false
    if (colour && !p.colours.includes(colour)) return false
    const a = attrsOf(p.slug)
    if (cover && !a.cover?.includes(cover)) return false
    if (support && a.support !== support) return false
    if (words.length) {
      const hay = norm([p.name[lang], p.name.en, p.desc[lang], ...p.details[lang], ...(a.cover || []).map(c => t.cover[c]), ...p.colours.map(c => COLOURS[c]?.name[lang] || '')].join(' '))
      if (!words.every(w => hay.includes(w))) return false
    }
    return true
  })
  const filtered = !!(q || size || colour || cover || support)
  // Keep the other choices when switching tabs.
  const keep = (k: string | null) => {
    const u = new URLSearchParams()
    if (k) u.set('k', k)
    if (q) u.set('q', q)
    if (size) u.set('sz', size)
    if (colour) u.set('c', colour)
    if (cover) u.set('cv', cover)
    if (support) u.set('sp', support)
    const s = u.toString()
    return `${pre}/shop${s ? '?' + s : ''}`
  }
  return (
    <section className="lw-page">
      <div className="lw-wrap">
        <div className="lw-center">
          <div className="lw-kicker">{t.shop_k}</div>
          <h1 className="lw-h2">{t.shop_t}</h1>
          <p className="lw-lead">{t.shop_d}</p>
        </div>
        <nav className="lw-tabs" aria-label={t.shop_k}>
          <Link href={keep(null)} aria-current={!kind ? 'page' : undefined}>{t.kinds.all}</Link>
          {KINDS.filter(x => all.some(p => p.kind === x)).map(x => (
            <Link key={x} href={keep(x)} aria-current={kind === x ? 'page' : undefined}>{t.kinds[x]}</Link>
          ))}
        </nav>
        <form className="lw-filt" action={`${pre}/shop`} method="get" role="search">
          {kind && <input type="hidden" name="k" value={kind} />}
          <input className="lw-filt-q" type="search" name="q" defaultValue={q} placeholder={t.s_ph} aria-label={t.s_ph} maxLength={60} />
          <details className="lw-filt-more" open={!!(size || colour || cover || support)}>
          <summary>{t.s_more}</summary>
          <div>
          {sizes.length > 0 && (
            <label><span>{t.s_size}</span>
              <select name="sz" defaultValue={size}><option value="">{t.s_any}</option>{sizes.map(s => <option key={s} value={s}>{s}</option>)}</select>
            </label>
          )}
          <label><span>{t.s_colour}</span>
            <select name="c" defaultValue={colour}><option value="">{t.s_any}</option>{colours.map(k => <option key={k} value={k}>{COLOURS[k].name[lang]}</option>)}</select>
          </label>
          {covers.length > 0 && (
            <label><span>{t.s_cover}</span>
              <select name="cv" defaultValue={cover}><option value="">{t.s_any}</option>{covers.map(c => <option key={c} value={c}>{t.cover[c]}</option>)}</select>
            </label>
          )}
          {supports.length > 0 && (
            <label><span>{t.s_support}</span>
              <select name="sp" defaultValue={support}><option value="">{t.s_any}</option>{supports.map(s => <option key={s} value={s}>{t.sup[s]}</option>)}</select>
            </label>
          )}
          </div>
          </details>
          <button type="submit" className="lw-btn lw-filt-go">{t.s_apply}</button>
        </form>
        <p className="lw-filt-n lw-small lw-muted">
          {t.s_count.replace('{n}', String(items.length))}
          {filtered && <> · <Link href={kind ? `${pre}/shop?k=${kind}` : `${pre}/shop`} className="lw-link">{t.s_clear}</Link></>}
        </p>
        {items.length ? (
          <div className="lw-pgrid">
            {items.map(p => <ProductCard key={p.id} p={p} lang={lang} country={country} pre={pre} comingText={t.coming} rating={ratings[p.id]} />)}
          </div>
        ) : <p className="lw-center lw-muted">{t.s_none}</p>}
        {items.some(p => p.sample) && <p className="lw-center lw-small lw-muted">{t.sample_note}</p>}
        <ComingCollection t={t} pre={pre} />
        <div className="lw-band">
          <div>
            <div className="lw-band-t">{t.shop_cta_t}</div>
            <p>{t.shop_cta_d}</p>
          </div>
          <Link href={`${pre || '/'}#join`} className="lw-btn">{t.f_join}</Link>
        </div>
      </div>
    </section>
  )
}
