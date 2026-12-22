import Link from 'next/link'
import { legereCtx } from '../ctx'
import { ComingCollection, ProductCard } from '../parts'
import { lwLiveProducts } from '@/lib/legere-db'
import { KINDS, type Kind } from '@/lib/legere'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Shop' }

export default async function LegereShop({ searchParams }: { searchParams: Promise<{ k?: string }> }) {
  const { lang, t, pre, country } = await legereCtx()
  const k = (await searchParams).k
  const kind = (KINDS as readonly string[]).includes(k || '') ? (k as Kind) : null
  const all = await lwLiveProducts()
  const items = kind ? all.filter(p => p.kind === kind) : all
  return (
    <section className="lw-page">
      <div className="lw-wrap">
        <div className="lw-center">
          <div className="lw-kicker">{t.shop_k}</div>
          <h1 className="lw-h2">{t.shop_t}</h1>
          <p className="lw-lead">{t.shop_d}</p>
        </div>
        <nav className="lw-tabs" aria-label={t.shop_k}>
          <Link href={`${pre}/shop`} aria-current={!kind ? 'page' : undefined}>{t.kinds.all}</Link>
          {KINDS.filter(x => all.some(p => p.kind === x)).map(x => (
            <Link key={x} href={`${pre}/shop?k=${x}`} aria-current={kind === x ? 'page' : undefined}>{t.kinds[x]}</Link>
          ))}
        </nav>
        <div className="lw-pgrid">
          {items.map(p => <ProductCard key={p.id} p={p} lang={lang} country={country} pre={pre} comingText={t.coming} />)}
        </div>
        {items.some(p => p.sample) && <p className="lw-center lw-small lw-muted">{t.sample_note}</p>}
        <ComingCollection t={t} pre={pre} lang={lang} />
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
