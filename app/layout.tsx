import './globals.css'
import type { Metadata, Viewport } from 'next'
import Nav from './_components/Nav'
import BottomNav from './_components/BottomNav'
import ConnStatus from './_components/ConnStatus'
import UserMenu from './_components/UserMenu'
import { getPendingCount } from '@/lib/records'
import { getCurrentUser } from '@/lib/auth'
import { can, visibleTabs } from '@/lib/perms'
import { getSettings } from '@/lib/settings'
import { currentBusiness } from '@/lib/business'
import BusinessSwitch, { BusinessProvider } from './_components/BusinessSwitch'
import ReminderBell from './_components/ReminderBell'
import { headers } from 'next/headers'

export const metadata: Metadata = {
  title: 'High End Point',
  description: 'Your Money Robot — one AI HQ for the whole business.',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'HEP', statusBarStyle: 'default' },
}

// theme-color drives the phone status-bar tint when installed to the home screen.
export const viewport: Viewport = {
  themeColor: '#1E2126',
  width: 'device-width',
  initialScale: 1,
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // The public shop draws its own page (app/shop/layout.tsx): no dashboard menus.
  const h = await headers()
  if (h.get('x-hep-shop') === '1') {
    return (
      <html lang={h.get('x-lw-lang') || 'en'}>
        <body>{children}</body>
      </html>
    )
  }
  const user = await getCurrentUser()

  // Signed out (login page) or still on a temporary password: no menus.
  if (!user || user.mustChangePassword) {
    return (
      <html lang="en">
        <body>{user ? <main className="main solo">{children}</main> : children}</body>
      </html>
    )
  }

  // Customer portal logins get a plain page: brand, their name, sign out — no business menus.
  if (user.portalCustomerId) {
    return (
      <html lang="en">
        <body>
          <div className="content">
            <header className="topbar" style={{ display: 'flex' }}>
              <div className="tb-brand" style={{ display: 'flex' }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/brand/hep-mark.png" alt="" aria-hidden="true" />
                <span>High End Point</span>
              </div>
              <UserMenu name={user.displayName} isAdmin={false} />
            </header>
            <main className="main">{children}</main>
          </div>
        </body>
      </html>
    )
  }

  const [settings, biz] = await Promise.all([getSettings(), currentBusiness()])
  const tabs = visibleTabs(user, settings.hiddenTabs)
  const pending = can(user, 'approvals', 'view') ? await getPendingCount() : 0
  return (
    <html lang="en">
      <body>
        <BusinessProvider value={{ names: settings.businessNames, current: biz }}>
        <div className="app">
          {/* Desktop sidebar — hidden on phones (BottomNav takes over ≤768px). */}
          <aside className="side">
            <div className="brand">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="logo" src="/brand/hep-mark.png" alt="" aria-hidden="true" />
              <span>High End Point</span>
            </div>
            <Nav tabs={tabs} pendingCount={pending} />
          </aside>
          <div className="content">
            <header className="topbar">
              <div className="tb-brand">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/brand/hep-mark.png" alt="" aria-hidden="true" />
                <span>High End Point</span>
              </div>
              <div className="tb-right">
                {/* The business picker is for the HEP team; a partner login (no Dashboard) doesn't need it. */}
                {user.isAdmin || can(user, 'dashboard', 'view') ? <BusinessSwitch /> : null}
                <ReminderBell user={user} />
                <UserMenu name={user.displayName} isAdmin={user.isAdmin} />
              </div>
            </header>
            <main className="main"><ConnStatus />{children}</main>
          </div>
        </div>
        {/* Phone bottom bar — hidden on desktop. */}
        <BottomNav tabs={tabs} />
        </BusinessProvider>
      </body>
    </html>
  )
}
