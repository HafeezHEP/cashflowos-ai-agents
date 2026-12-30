import Link from 'next/link'
import { notFound } from 'next/navigation'
import { payReady, productBySlug, toyyibReady } from '@/lib/shop'
import { activeGateway } from '@/lib/chip'
import { shopCtx } from '../../ctx'
import { Cover, kindText, priceText, promoText, shortOf, titleOf } from '../../parts'
import { BuyForm, SampleForm } from '../../ShopClient'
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
  const p = await productBySlug(slug)
  if (!p) notFound()
  const body = lang === 'ms' ? p.bodyMs : p.body
  const bullets = lang === 'ms' ? p.bulletsMs : p.bullets
  const free = p.price <= 0
  const up = p.upsell ? await productBySlug(p.upsell) : null
  const save = up?.bundleSave ?? 0
  return (
    <section className="s-wrap s-sec s-sec-top">
      <Link href={`${pre}/products`} className="s-link s-back">← {t.back}</Link>
      <div className="s-prod">
        <div className="s-prod-cover"><Cover p={p} lang={lang} t={t} big /></div>
        <div className="s-prod-info">
          <span className="s-chip">{kindText(p.kind, t)}</span>
          <h1>{titleOf(p, lang)}</h1>
          <p className="s-lead">{shortOf(p, lang)}</p>
          <div className="s-price-row s-price-big">
            <span className="s-price">{priceText(p.price, t)}</span>
            {p.oldPrice && <s className="s-old">{priceText(p.oldPrice, t)}</s>}
          </div>
          {p.promoUntil && <p className="s-promo">{promoText(p.promoUntil, lang)}</p>}
          <BuyForm productId={p.id} lang={lang} free={free} ready={p.hasFile && (free || payReady())} needPhone={!free && (await activeGateway(toyyibReady())) === 'toyyibpay'} price={p.price} name={p.title} />
          {!free && p.samplePath && <SampleForm productId={p.id} lang={lang} name={p.title} />}
          <PixelEvent event="ViewContent" data={{ content_ids: [String(p.id)], content_name: p.title, content_type: 'product', value: p.price, currency: 'MYR' }} />
          <ul className="s-ticks">
            <li>⚡ {t.instant}</li>
          </ul>
          {up && (
            <Link href={`${pre}/p/${up.slug}`} className="s-upsell">
              {up.coverUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={up.coverUrl} alt="" loading="lazy" />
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
      {p.gallery.length > 0 && (
        <div className="s-gallery-wrap">
          <h2>{t.look_inside}</h2>
          <p className="s-muted s-small">{t.look_inside_note}</p>
          <div className="s-gallery">
            {p.gallery.map((src, i) => (
              <a key={src} href={src} target="_blank" rel="noreferrer" className="s-gal-item">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt={`${titleOf(p, lang)} — ${i + 1}`} loading="lazy" />
              </a>
            ))}
          </div>
        </div>
      )}
      {(bullets.length > 0 || body) && (
        <div className="s-prod-more">
          {bullets.length > 0 && (
            <div>
              <h2>{t.whats_inside}</h2>
              <ul className="s-bullets">{bullets.map(b => <li key={b}>{b}</li>)}</ul>
            </div>
          )}
          {body && <div className="s-body">{body.split(/\n{2,}/).map((para, i) => <p key={i}>{para}</p>)}</div>}
        </div>
      )}
    </section>
  )
}
