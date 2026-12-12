'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import Icon from './Icon'
import type { TabDef } from '@/lib/perms'

// The slide-up "More" sheet for phones: the rest of the user's tabs, plus
// My account and Sign out.
export default function MoreSheet({ tabs, open, onClose }: { tabs: TabDef[]; open: boolean; onClose: () => void }) {
  const path = usePathname()
  if (!open) return null
  async function signOut() {
    await fetch('/api/logout', { method: 'POST' }).catch(() => {})
    window.location.href = '/login'
  }
  return (
    <div className="ms-backdrop" onClick={onClose} role="presentation">
      <div className="ms-panel" role="dialog" aria-modal="true" aria-label="More sections" onClick={e => e.stopPropagation()}>
        <div className="ms-handle" aria-hidden="true" />
        <p className="ms-title">All sections</p>
        <div className="ms-grid">
          {tabs.map(t => (
            <Link key={t.href} href={t.href} className={path === t.href ? 'active' : ''} onClick={onClose}>
              <Icon name={t.icon} size={22} />
              <span>{t.label}</span>
            </Link>
          ))}
          <Link href="/account" className={path === '/account' ? 'active' : ''} onClick={onClose}>
            <Icon name="user" size={22} />
            <span>My account</span>
          </Link>
          <button type="button" className="ms-signout" onClick={signOut}>
            <Icon name="logout" size={22} />
            <span>Sign out</span>
          </button>
        </div>
        <button type="button" className="ms-close" onClick={onClose}>Close</button>
      </div>
    </div>
  )
}
