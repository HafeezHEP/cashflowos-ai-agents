import Link from 'next/link'
import { notFound } from 'next/navigation'
import { liveProducts, payReady, productBySlug, toyyibReady } from '@/lib/shop'
import { activeGateway } from '@/lib/chip'
import { shopCtx } from '../../ctx'
import { audienceOf } from '../../audience'
import { Cover, pic, priceText, ProductCard, promoText, shortOf, splitTitle, titleOf } from '../../parts'
import { BuyBar, BuyForm, SampleForm } from '../../ShopClient'
import { PixelEvent } from '../../Pixel'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const [{ lang }, p] = await Promise.all([shopCtx(), params.then(x => productBySlug(x.slug))])
  if (!p) return { title: 'Not found' }
  const title = titleOf(p, lang)
  const description = shortOf(p, lang)
  // What WhatsApp, Facebook and LinkedIn show when someone shares the link.
  const images = p.coverUrl ? [{ url: p.coverUrl, width: 1200, height: 900, alt: title }] : undefined
  return {
    title,
    description,
    openGraph: { type: 'website', title, description, siteName: 'High End Point', images },
    twitter: { card: 'summary_large_image', title, description, images: p.coverUrl ? [p.coverUrl] : undefined },
  }
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const [{ lang, t, pre }, { slug }] = await Promise.all([shopCtx(), params])
  const [p, all] = await Promise.all([productBySlug(slug), liveProducts()])
  if (!p) notFound()
  const [name, detail] = splitTitle(titleOf(p, lang))
  const ready = p.hasFile && (p.price <= 0 || payReady())
  const body = lang === 'ms' ? p.bodyMs : p.body
  const bullets = lang === 'ms' ? p.bulletsMs : p.bullets
  const free = p.price <= 0
  const up = p.upsell ? await productBySlug(p.upsell) : null
  const save = up?.bundleSave ?? 0
  const related = all.filter(x => x.price > 0 && x.id !== p.id && x.id !== up?.id && audienceOf(x) === audienceOf(p)).sort((a, b) => b.id - a.id).slice(0, 4)
  // Price and picture in Google's results. No reviews here until real ones exist.
  const ld = {
    '@context': 'https://schema.org', '@type': 'Product', name: titleOf(p, lang), description: shortOf(p, lang), sku: String(p.id),
    image: [p.coverUrl, ...p.gallery].filter(Boolean), brand: { '@type': 'Brand', name: 'High End Point' },
    offers: {
      '@type': 'Offer', price: p.price, priceCurrency: 'MYR', priceValidUntil: p.promoUntil ?? undefined,
      availability: `https://schema.org/${ready ? 'InStock' : 'OutOfStock'}`,
      url: `https://shop.highendpoint.com${lang === 'ms' ? '/ms' : ''}/p/${p.slug}`,
    },
  }
  return (
    <section className="s-wrap s-sec s-sec-top">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, '\\u003c') }} />
      <Link href={`${pre}/products`} className="s-link s-back">← {t.back}</Link>
      <div className="s-prod s-prod2">
        <div className="s-col">
          <div className="s-prod-cover"><Cover p={p} lang={lang} t={t} big /></div>
          {p.gallery.length > 0 && (
            <div className="s-gallery-wrap">
              <h2>{t.look_inside}</h2>
              <p className="s-muted s-small">{t.look_inside_note}</p>
              <div className="s-gallery">
                {p.gallery.map((src, i) => (
                  <a key={src} href={src} target="_blank" rel="noreferrer" className="s-gal-item">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img {...pic(src, '(max-width: 900px) 270px, 200px')} alt={`${titleOf(p, lang)} — ${i + 1}`} loading="lazy" />
                  </a>
                ))}
              </div>
            </div>
          )}
          {bullets.length > 0 && (
            <div className="s-inside">
              <h2>{t.whats_inside}</h2>
              <ul className="s-bullets">{bullets.map(b => <li key={b}>{b}</li>)}</ul>
            </div>
          )}
          {body && <div className="s-body">{body.split(/\n{2,}/).map((para, i) => <p key={i}>{para}</p>)}</div>}
        </div>
        <div className="s-col s-col-buy">
          <div className="s-prod-head">
            <h1>{name}</h1>
            {detail && <p className="s-detail">{detail}</p>}
            <div className="s-price-row s-price-big">
              <span className="s-price">{priceText(p.price, t)}</span>
              {p.oldPrice && <s className="s-old">{priceText(p.oldPrice, t)}</s>}
            </div>
            {p.promoUntil && <p className="s-promo">{promoText(p.promoUntil, lang)}</p>}
            <p className="s-lead">{shortOf(p, lang)}</p>
            {!free && <p className="s-muted s-small">⚡ {t.instant}</p>}
          </div>
          <div className="s-buy-col" id="beli">
            <BuyForm productId={p.id} lang={lang} free={free} ready={ready} needPhone={!free && (await activeGateway(toyyibReady())) === 'toyyibpay'} price={p.price} name={p.title} />
            {!free && p.samplePath && <SampleForm productId={p.id} lang={lang} name={p.title} />}
            <PixelEvent event="ViewContent" data={{ content_ids: [String(p.id)], content_name: p.title, content_type: 'product', value: p.price, currency: 'MYR' }} />
            {up && (
              <Link href={`${pre}/p/${up.slug}`} className="s-upsell">
                {up.coverUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img {...pic(up.coverUrl, '112px')} alt="" loading="lazy" />
                )}
                <span className="s-upsell-text">
                  <b>{lang === 'ms' ? 'Ajar Matematik juga?' : 'Teach Maths too?'}</b>
                  <span>{titleOf(up, lang)}</span>
                  <span className="s-upsell-price">
                    {priceText(up.price, t)}
                    {up.oldPrice && <s className="s-old">{priceText(up.oldPrice, t)}</s>}
                    {save > 0 && <em>{lang === 'ms' ? `Jimat RM${save} berbanding beli berasingan` : `Save RM${save} vs buying both`}</em>}
                  </span>
                  <span className="s-link">{lang === 'ms' ? 'Lihat pakej →' : 'See the combo →'}</span>
                </span>
              </Link>
            )}
          </div>
        </div>
      </div>
      {related.length > 0 && (
        <div className="s-related">
          <h2>{t.related}</h2>
          <div className="s-grid">{related.map(x => <ProductCard key={x.id} p={x} lang={lang} t={t} pre={pre} />)}</div>
        </div>
      )}
      {ready && <BuyBar price={priceText(p.price, t)} label={free ? t.get_free : t.buy_now} />}
    </section>
  )
}
