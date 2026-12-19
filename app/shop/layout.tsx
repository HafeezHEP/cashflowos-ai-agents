import type { Metadata, Viewport } from 'next'
import Link from 'next/link'
import { shopCtx } from './ctx'
import { LangSwitch, VisitBeacon } from './ShopClient'
import './shop.css'

export const metadata: Metadata = {
  title: { default: 'HEP Digital — High End Point', template: '%s · HEP Digital' },
  description: 'Practical e-books, templates and tools by High End Point. Pay with FPX or card and download instantly.',
  manifest: null,
  openGraph: { title: 'HEP Digital — High End Point', description: 'E-books, templates and tools. Instant download.', siteName: 'High End Point' },
}
export const viewport: Viewport = { themeColor: '#0E0F12' }

export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  const { lang, t, pre } = await shopCtx()
  return (
    <div className="shop" lang={lang === 'ms' ? 'ms' : 'en'}>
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
            <span className="s-muted">© {new Date().getFullYear()} High End Point</span>
          </div>
        </div>
      </footer>
      <VisitBeacon />
    </div>
  )
}
