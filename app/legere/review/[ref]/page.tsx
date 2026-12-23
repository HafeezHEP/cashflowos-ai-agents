import { legereCtx } from '../../ctx'
import { ReviewForm, type ReviewItem } from '../../LegerePlus'
import { lwProducts } from '@/lib/legere-db'
import { reviewOrder } from '@/lib/legere-reviews'
import { langImage } from '@/lib/legere-looks'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Write a review', robots: { index: false } }

// The buyer's private review page (link from the "How do you like it?" email).
export default async function LegereReview({ params, searchParams }: { params: Promise<{ ref: string }>; searchParams: Promise<{ k?: string }> }) {
  const { lang, t } = await legereCtx()
  const { ref } = await params
  const { k } = await searchParams
  const ctx = await reviewOrder(ref, k)
  const products = ctx ? await lwProducts() : []
  const items: ReviewItem[] = ctx ? ctx.ids.map(id => products.find(p => p.id === id)).filter((p): p is NonNullable<typeof p> => !!p).map(p => ({
    id: p.id, name: p.name[lang], img: p.image ? langImage(p.image, lang) : '', done: ctx.reviewed.includes(p.id),
  })) : []
  return (
    <section className="lw-page">
      <div className="lw-wrap lw-narrow">
        <div className="lw-center lw-wish-h">
          <h1 className="lw-h2">{t.rv_t}</h1>
          <p className="lw-lead">{ctx ? t.rv_d : t.rv_bad}</p>
        </div>
        {ctx && <ReviewForm items={items} lang={lang} orderRef={ref} k={String(k)} firstName={String(ctx.order.meta?.customer || '').split(' ')[0]} />}
      </div>
    </section>
  )
}
