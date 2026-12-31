import type { Metadata, Viewport } from 'next'
import Link from 'next/link'
import { Playfair_Display, Montserrat } from 'next/font/google'
import { legereCtx } from './ctx'
import { SITE } from './meta'
import { COMPANY, PRE_LAUNCH, waFor } from '@/lib/legere'
import { BagLink, CountrySwitch, LangSwitch } from './LegereClient'
import { AnnounceBar, VisitBeacon, WhatsAppFab, WishNav } from './LegerePlus'
import { AccountNav, WishSync } from './LegereAccount'
import './legere.css'

const serif = Playfair_Display({ subsets: ['latin'], weight: ['400', '500'], style: ['normal', 'italic'], variable: '--lw-serif' })
const sans = Montserrat({ subsets: ['latin'], weight: ['300', '400', '500'], variable: '--lw-sans' })

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: 'Légère Wear — House of REVA', template: '%s · Légère Wear' },
  description: 'Soft, flattering activewear made for women, with modest pieces for full coverage. Coming soon: join our private list for early access.',
  manifest: null,
  appleWebApp: { capable: true, title: 'Légère Wear', statusBarStyle: 'default' },
  icons: { icon: '/legere/emblem.png', apple: '/legere/emblem.png' },
  openGraph: { type: 'website', title: 'Légère Wear — Move. Breathe. Grow.', description: "Light luxury activewear for women. Some weights aren't on the bar. Coming soon.", siteName: 'Légère Wear — House of REVA', images: [{ url: '/legere/home/share.jpg' }] },
}
export const viewport: Viewport = { themeColor: '#F5F1EB' }

export default async function LegereLayout({ children }: { children: React.ReactNode }) {
  const { lang, t, pre, country } = await legereCtx()
  return (
    <div className={`lw ${serif.variable} ${sans.variable}`} lang={lang}>
      <AnnounceBar items={t.ann} pre={pre} label={t.ann_l} />
      <header className="lw-top">
        <div className="lw-wrap lw-top-in">
          <Link href={pre || '/'} className="lw-logo" aria-label="Légère Wear, House of REVA">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/legere/wordmark.png" alt="Légère Wear, House of REVA" />
          </Link>
          <nav className="lw-nav">
            <Link href={`${pre}/shop`}>{t.nav_shop}</Link>
            <Link href={`${pre}/ootd`}>{t.nav_ootd}</Link>
            <Link href={`${pre}/studio`}>{t.nav_studio}</Link>
            <Link href={`${pre}/about`}>{t.nav_about}</Link>
          </nav>
          <div className="lw-top-r">
            <WishNav href={`${pre}/wishlist`} lang={lang} />
            <AccountNav href={`${pre}/account`} lang={lang} />
            {!PRE_LAUNCH && <BagLink href={`${pre}/cart`} label={t.bag} />}
            <CountrySwitch country={country} lang={lang} />
            <LangSwitch lang={lang} />
          </div>
        </div>
      </header>
      <main>{children}</main>
      <footer className="lw-foot">
        <div className="lw-wrap lw-foot-in">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="lw-foot-logo" src="/legere/wordmark.png" alt="Légère Wear, House of REVA" />
          <nav className="lw-foot-nav">
            <Link href={`${pre}/shop`}>{t.nav_shop}</Link>
            <Link href={`${pre}/ootd`}>{t.nav_ootd}</Link>
            <Link href={`${pre}/studio`}>{t.nav_studio}</Link>
            <Link href={`${pre}/about`}>{t.nav_about}</Link>
            <Link href={`${pre}/help`}>{t.nav_help}</Link>
            <Link href={`${pre}/policies`}>{t.policies}</Link>
            <Link href={`${pre}/terms`}>{t.terms}</Link>
            <a href="https://www.instagram.com/legerewear/" target="_blank" rel="noopener noreferrer">Instagram</a>
          </nav>
          <span className="lw-foot-country"><CountrySwitch country={country} lang={lang} /></span>
          <span className="lw-muted">© {new Date().getFullYear()} Légère Wear. {t.rights}</span>
          <p className="lw-foot-co">{t.co_brand} <b>{COMPANY.name}</b> ({COMPANY.ssm}) · {COMPANY.address} · {t.wa_l} <a href={`https://wa.me/${COMPANY.wa}`} target="_blank" rel="noopener noreferrer">{COMPANY.phone}</a></p>
        </div>
      </footer>
      <WhatsAppFab wa={waFor(country)} label={t.wa_chat} />
      <WishSync />
      <VisitBeacon />
    </div>
  )
}
