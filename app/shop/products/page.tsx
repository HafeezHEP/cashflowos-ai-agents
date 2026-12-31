import Link from 'next/link'
import { KINDS, liveProducts } from '@/lib/shop'
import { shopCtx } from '../ctx'
import { kindText, ProductCard } from '../parts'
import { AUDIENCES, audienceText, inAudience, matchesQuery, type Audience } from '../audience'

export const dynamic = 'force-dynamic'
export const generateMetadata = async () => ({ title: (await shopCtx()).t.all_products })

export default async function ShopProducts({ searchParams }: { searchParams: Promise<{ k?: string; a?: string; q?: string }> }) {
  const [{ lang, t, pre }, products, sp] = await Promise.all([shopCtx(), liveProducts(), searchParams])
  const kind = (KINDS as readonly string[]).includes(sp.k ?? '') ? sp.k : null
  const aud = (AUDIENCES as readonly string[]).includes(sp.a ?? '') ? (sp.a as Audience) : null
  const q = (sp.q ?? '').trim().slice(0, 80)
  const kinds = KINDS.filter(k => products.some(p => p.kind === k))
  const shown = products.filter(p => (!kind || p.kind === kind) && (!aud || inAudience(p, aud)) && (!q || matchesQuery(p, q)))
  const link = (o: { a?: string | null; k?: string | null }) => {
    const u = new URLSearchParams()
    if (o.a) u.set('a', o.a)
    if (o.k) u.set('k', o.k)
    if (q) u.set('q', q)
    const s = u.toString()
    return `${pre}/products${s ? `?${s}` : ''}`
  }
  return (
    <section className="s-wrap s-sec s-sec-top">
      <div className="s-list-h">
        <h1 className="s-page-h">{aud ? audienceText(aud, t)[0] : t.all_products}</h1>
        <form className="s-search s-search-sm" action={`${pre}/products`} method="get" role="search">
          {aud && <input type="hidden" name="a" value={aud} />}
          {kind && <input type="hidden" name="k" value={kind} />}
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
          <input name="q" type="search" defaultValue={q} placeholder={t.search_ph} aria-label={t.search_ph} autoComplete="off" />
          <button type="submit" className="s-btn s-btn-gold">{t.search_go}</button>
        </form>
      </div>
      <nav className="s-filter" aria-label="Filter">
        <Link href={link({ k: kind })} aria-current={!aud ? 'page' : undefined}>{t.kind_all}</Link>
        {AUDIENCES.map(a => (
          <Link key={a} href={link({ a, k: kind })} aria-current={aud === a ? 'page' : undefined}>{audienceText(a, t)[0]}</Link>
        ))}
      </nav>
      {kinds.length > 1 && (
        <nav className="s-filter s-filter-sub" aria-label="Type">
          {kinds.map(k => (
            <Link key={k} href={link({ a: aud, k: kind === k ? null : k })} aria-current={kind === k ? 'page' : undefined}>{kindText(k, t)}</Link>
          ))}
        </nav>
      )}
      {q && (
        <p className="s-muted s-results">
          {t.results_for} “{q}” · {shown.length} {t.items} · <Link className="s-link" href={link({ a: aud, k: kind }).replace(/[?&]q=[^&]*/, '')}>{t.clear}</Link>
        </p>
      )}
      {shown.length ? (
        <div className="s-grid">{shown.map(p => <ProductCard key={p.id} p={p} lang={lang} t={t} pre={pre} />)}</div>
      ) : (
        <p className="s-empty">{t.empty}</p>
      )}
    </section>
  )
}
