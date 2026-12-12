'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import Icon from './Icon'
import type { TabDef } from '@/lib/perms'

// The slide-up "More" sheet for phones: the rest of the user's tabs in the same
// drop-down groups as the desktop menu, plus My account and Sign out.
export default function MoreSheet({ tabs, open, onClose }: { tabs: TabDef[]; open: boolean; onClose: () => void }) {
  const path = usePathname()
  const groups: { label: string; tabs: TabDef[] }[] = []
  for (const t of tabs) {
    const g = groups.find(x => x.label === t.group)
    if (g) g.tabs.push(t)
    else groups.push({ label: t.group, tabs: [t] })
  }
  // One-tab groups (Help, Settings) don't need a drop-down: show them as tiles at the bottom.
  const singles = groups.filter(g => g.tabs.length === 1).map(g => g.tabs[0])
  const folds = groups.filter(g => g.tabs.length > 1)
  const here = folds.find(g => g.tabs.some(t => t.href === path))?.label
  const [openGroup, setOpenGroup] = useState<string | null>(here ?? folds[0]?.label ?? null)
  if (!open) return null
  async function signOut() {
    await fetch('/api/logout', { method: 'POST' }).catch(() => {})
    window.location.href = '/login'
  }
  return (
    <div className="ms-backdrop" onClick={onClose} role="presentation">
      <div className="ms-panel" role="dialog" aria-modal="true" aria-label="More sections" onClick={e => e.stopPropagation()}>
        <div className="ms-handle" aria-hidden="true" />
        {folds.map(g => {
          const isOpen = openGroup === g.label
          return (
            <div className={`ms-group${isOpen ? ' open' : ''}`} key={g.label}>
              <button type="button" className="ms-toggle" aria-expanded={isOpen} onClick={() => setOpenGroup(isOpen ? null : g.label)}>
                <span>{g.label}</span>
                <svg className="chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
              </button>
              {isOpen ? (
                <div className="ms-grid">
                  {g.tabs.map(t => (
                    <Link key={t.href} href={t.href} className={path === t.href ? 'active' : ''} onClick={onClose}>
                      <Icon name={t.icon} size={22} />
                      <span>{t.label}</span>
                    </Link>
                  ))}
                </div>
              ) : null}
            </div>
          )
        })}
        <div className="ms-grid ms-foot">
          {singles.map(t => (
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
