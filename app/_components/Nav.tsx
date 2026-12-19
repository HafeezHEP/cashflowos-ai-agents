'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import Icon from './Icon'
import type { TabDef } from '@/lib/perms'

// The desktop sidebar. Tabs are grouped (Marketing, Operations, Finance…) and each
// group is a drop-down: tap the group name to open or close it. The group you are
// in opens by itself, and Marketing (home of Online Shop) always starts open.
// Only the tabs this user may open are passed in.
// This group starts open so Online Shop is visible without a click.
const ALWAYS_OPEN = 'Marketing'

export default function Nav({ tabs, pendingCount }: { tabs: TabDef[]; pendingCount?: number }) {
  const path = usePathname()
  const groups: { label: string; tabs: TabDef[] }[] = []
  for (const t of tabs) {
    const g = groups.find(x => x.label === t.group)
    if (g) g.tabs.push(t)
    else groups.push({ label: t.group, tabs: [t] })
  }
  const isActive = (href: string) => (href === '/' ? path === '/' || path === '/world' : path === href || path.startsWith(href + '/'))
  const current = groups.find(g => g.tabs.some(t => isActive(t.href)))?.label
  const startOpen = (cur?: string) => [...new Set([cur, ALWAYS_OPEN].filter((g): g is string => !!g))]
  const [open, setOpen] = useState<string[]>(() => startOpen(current))
  // Moving to a tab in another group opens that group (and closes the rest, except Marketing).
  useEffect(() => { if (current) setOpen(startOpen(current)) }, [current])

  return (
    <nav className="nav">
      {groups.map(group => {
        // A group with one tab (e.g. Dashboard) is just a link — nothing to fold.
        if (group.tabs.length === 1) {
          const t = group.tabs[0]
          return (
            <div className="nav-group single" key={group.label}>
              <NavLink t={t} active={isActive(t.href)} badge={t.key === 'approvals' ? pendingCount : 0} />
            </div>
          )
        }
        const isOpen = open.includes(group.label)
        const badge = group.tabs.some(t => t.key === 'approvals') ? pendingCount : 0
        return (
          <div className={`nav-group fold${isOpen ? ' open' : ''}`} key={group.label}>
            <button
              type="button"
              className={`nav-toggle${group.label === current ? ' here' : ''}`}
              aria-expanded={isOpen}
              onClick={() => setOpen(o => (isOpen ? o.filter(g => g !== group.label) : [...o, group.label]))}
            >
              <span>{group.label}</span>
              <span className="nav-toggle-end">
                {!isOpen && badge ? <span className="nav-badge">{badge}</span> : null}
                <svg className="chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
              </span>
            </button>
            {isOpen ? (
              <div className="nav-items">
                {group.tabs.map(t => (
                  <NavLink key={t.href} t={t} active={isActive(t.href)} badge={t.key === 'approvals' ? pendingCount : 0} />
                ))}
              </div>
            ) : null}
          </div>
        )
      })}
    </nav>
  )
}

function NavLink({ t, active, badge }: { t: TabDef; active: boolean; badge?: number }) {
  return (
    <Link href={t.href} className={active ? 'active' : ''}>
      <span className="nav-item">
        <Icon name={t.icon} />
        <span>{t.label}</span>
      </span>
      {badge ? <span className="nav-badge" aria-label={`${badge} pending`}>{badge}</span> : null}
    </Link>
  )
}
