import type { Metadata, Viewport } from 'next'
import Link from 'next/link'
import { shopCtx } from './ctx'
import { LangSwitch, VisitBeacon } from './ShopClient'
import { GlowTracker } from './Hero3D'
import { MetaPixel } from './Pixel'
import { COMPANY } from '@/lib/legere'
import './shop.css'

export async function generateMetadata(): Promise<Metadata> {
  const { lang, t, path } = await shopCtx()
  const title = `${t.hero2_title_a} ${t.hero2_title_b}`.replace(/\.$/, '') + ' · HEP Digital'
  return {
    title: { default: title, template: '%s · HEP Digital' },
    description: t.hero2_sub,
    manifest: null,
    metadataBase: new URL('https://shop.highendpoint.com'),
    // One address per language, so Google lists the BM page to people who search in BM.
    alternates: {
      canonical: (lang === 'ms' ? '/ms' : '') + path || '/',
      languages: { en: path || '/', ms: `/ms${path}`, 'x-default': path || '/' },
    },
    openGraph: {
      type: 'website',
      title,
      description: t.hero2_sub,
      siteName: 'High End Point',
      images: [{ url: '/brand/shop-share.jpg', width: 1200, height: 900, alt: 'High End Point digital products' }],
    },
    twitter: { card: 'summary_large_image', images: ['/brand/shop-share.jpg'] },
  }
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
            <p className="s-foot-me">
              <a href="mailto:hello@highendpoint.com">hello@highendpoint.com</a>
              <a href="https://www.instagram.com/feezzleahha/" target="_blank" rel="noreferrer">Instagram</a>
              <a href="https://www.tiktok.com/@hafeezhep" target="_blank" rel="noreferrer">TikTok</a>
              <a href="https://www.facebook.com/people/High-End-Point-Sdn-Bhd/61574464120061/" target="_blank" rel="noreferrer">Facebook</a>
            </p>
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
