import Link from 'next/link'
import { KINDS, liveProducts } from '@/lib/shop'
import { shopCtx } from '../ctx'
import { kindText, ProductCard } from '../parts'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Products' }

export default async function ShopProducts({ searchParams }: { searchParams: Promise<{ k?: string }> }) {
  const [{ lang, t, pre }, products, sp] = await Promise.all([shopCtx(), liveProducts(), searchParams])
  const kind = (KINDS as readonly string[]).includes(sp.k ?? '') ? sp.k : null
  const kinds = KINDS.filter(k => products.some(p => p.kind === k))
  const shown = kind ? products.filter(p => p.kind === kind) : products
  return (
    <section className="s-wrap s-sec s-sec-top">
      <h1 className="s-page-h">{t.all_products}</h1>
      {kinds.length > 1 && (
        <nav className="s-filter" aria-label="Filter">
          <Link href={`${pre}/products`} aria-current={!kind ? 'page' : undefined}>{t.kind_all}</Link>
          {kinds.map(k => (
            <Link key={k} href={`${pre}/products?k=${k}`} aria-current={kind === k ? 'page' : undefined}>{kindText(k, t)}</Link>
          ))}
        </nav>
      )}
      {shown.length ? (
        <div className="s-grid">{shown.map(p => <ProductCard key={p.id} p={p} lang={lang} t={t} pre={pre} />)}</div>
      ) : (
        <p className="s-empty">{t.empty}</p>
      )}
    </section>
  )
}
