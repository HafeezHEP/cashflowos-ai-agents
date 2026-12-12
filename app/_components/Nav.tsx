'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import Icon from './Icon'
import type { TabDef } from '@/lib/perms'

// The desktop sidebar. It only lists the tabs this user may open (the layout
// passes them in, already filtered by their permissions).
export default function Nav({ tabs, pendingCount }: { tabs: TabDef[]; pendingCount?: number }) {
  const path = usePathname()
  const groups: { label: string; tabs: TabDef[] }[] = []
  for (const t of tabs) {
    const g = groups.find(x => x.label === t.group)
    if (g) g.tabs.push(t)
    else groups.push({ label: t.group, tabs: [t] })
  }
  const isActive = (href: string) => (href === '/' ? path === '/' : path === href || path.startsWith(href + '/'))
  return (
    <nav className="nav">
      {groups.map(group => (
        <div className="nav-group" key={group.label}>
          <p className="nav-label">{group.label}</p>
          {group.tabs.map(t => (
            <Link key={t.href} href={t.href} className={isActive(t.href) ? 'active' : ''}>
              <span className="nav-item">
                <Icon name={t.icon} />
                <span>{t.label}</span>
              </span>
              {t.key === 'approvals' && pendingCount ? (
                <span className="nav-badge" aria-label={`${pendingCount} pending`}>{pendingCount}</span>
              ) : null}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  )
}
