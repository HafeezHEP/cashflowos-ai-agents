import type { Metadata, Viewport } from 'next'
import Link from 'next/link'
import { shopCtx } from './ctx'
import { LangSwitch, VisitBeacon } from './ShopClient'
import { GlowTracker } from './Hero3D'
import { MetaPixel } from './Pixel'
import { COMPANY } from '@/lib/legere'
import './shop.css'

export const metadata: Metadata = {
  title: { default: 'HEP Digital — High End Point', template: '%s · HEP Digital' },
  description: 'Printable kits, planners and guides by High End Point, in English and BM. Pay with FPX or DuitNow QR and download instantly.',
  manifest: null,
  metadataBase: new URL('https://shop.highendpoint.com'),
  openGraph: {
    type: 'website',
    title: 'HEP Digital — High End Point',
    description: 'Printable tools for good money habits, from kids to grown-ups. Instant download.',
    siteName: 'High End Point',
    images: [{ url: '/brand/shop-share.jpg', width: 1200, height: 900, alt: 'High End Point digital products' }],
  },
  twitter: { card: 'summary_large_image', images: ['/brand/shop-share.jpg'] },
}
export const viewport: Viewport = { themeColor: '#0E0F12' }

export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  const { lang, t, pre } = await shopCtx()
  return (
    <div className="shop shop-v2" lang={lang === 'ms' ? 'ms' : 'en'}>
      <header className="s-top">
        <div className="s-wrap s-top-in">
          <Link href={pre || '/'} className="s-brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/hep-mark.png" alt="" aria-hidden="true" />
            <span>HIGH END POINT</span>
          </Link>
          <nav className="s-nav">
            <Link href={`${pre}/products`}>{t.nav_products}</Link>
            <Link href={`${pre || '/'}#why`} className="s-hide-sm">{t.nav_about}</Link>
            <Link href={`${pre || '/'}#faq`} className="s-hide-sm">{t.nav_faq}</Link>
            <LangSwitch lang={lang} />
          </nav>
        </div>
      </header>
      <main>{children}</main>
      <footer className="s-foot">
        <div className="s-wrap s-foot-in">
          <div>
            <div className="s-brand s-brand-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/hep-mark.png" alt="" aria-hidden="true" />
              <span>HIGH END POINT</span>
            </div>
            <p className="s-muted">{t.footer_tag}</p>
          </div>
          <div className="s-foot-links">
            <Link href={`${pre}/products`}>{t.nav_products}</Link>
            <Link href={`${pre}/policies`}>{t.policies}</Link>
            <span className="s-muted">© {new Date().getFullYear()} {COMPANY.name} · SSM {COMPANY.ssm}</span>
          </div>
        </div>
      </footer>
      <VisitBeacon />
      <GlowTracker />
      <MetaPixel />
    </div>
  )
}
