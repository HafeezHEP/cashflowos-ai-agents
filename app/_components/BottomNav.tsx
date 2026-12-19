'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import Icon from './Icon'
import MoreSheet from './MoreSheet'
import type { TabDef } from '@/lib/perms'

// The phone bottom bar (≤768px): the user's first five allowed tabs + "More"
// for the rest (including My account and Sign out).
export default function BottomNav({ tabs }: { tabs: TabDef[] }) {
  const path = usePathname()
  const [moreOpen, setMoreOpen] = useState(false)
  // The five most-used tabs go on the bar (if this person may open them); the rest go in More.
  const PREFERRED = ['dashboard', 'online-shop', 'cash-in', 'leads', 'tasks']
  const primary = [
    ...PREFERRED.map(k => tabs.find(t => t.key === k)).filter((t): t is TabDef => !!t),
    ...tabs.filter(t => !PREFERRED.includes(t.key)),
  ].slice(0, 5)
  const more = tabs.filter(t => !primary.includes(t))
  const moreActive = more.some(t => t.href === path) || path === '/account'
  return (
    <>
      <nav className="bottomnav">
        {primary.map(t => (
          <Link key={t.href} href={t.href} className={path === t.href || (t.href === '/' && path === '/world') ? 'active' : ''} onClick={() => setMoreOpen(false)}>
            <Icon name={t.icon} size={20} />
            {t.label}
          </Link>
        ))}
        <button
          type="button"
          className={`bn-more${moreActive ? ' active' : ''}`}
          onClick={() => setMoreOpen(v => !v)}
          aria-haspopup="dialog"
          aria-expanded={moreOpen}
        >
          <span className="ico" aria-hidden="true">⋯</span>
          More
        </button>
      </nav>
      <MoreSheet tabs={more} open={moreOpen} onClose={() => setMoreOpen(false)} />
    </>
  )
}
