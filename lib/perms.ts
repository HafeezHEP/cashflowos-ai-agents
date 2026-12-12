// The tab list + permission vocabulary. Plain TypeScript (no secrets, no DB) so
// both server code and client components can import it.
//
// A user's `perms` is a map of tab key → 'none' | 'view' | 'edit'. Admins skip the
// map entirely: they can view and edit everything, plus the Admin tab.

export type Level = 'none' | 'view' | 'edit'
export type IconName =
  | 'home' | 'cashin' | 'cashout' | 'leads' | 'customers' | 'content' | 'tasks'
  | 'approvals' | 'robot' | 'vault' | 'admin' | 'user' | 'logout' | 'plus' | 'edit' | 'trash' | 'search'
  | 'invoice' | 'box' | 'staff' | 'doc' | 'guide' | 'cart' | 'wallet'

export type TabDef = {
  key: string
  href: string
  label: string
  group: string
  icon: IconName
  /** false = the tab has nothing to edit, so only "no access / view" is offered. */
  editable: boolean
}

export const TAB_DEFS: TabDef[] = [
  { key: 'dashboard', href: '/', label: 'Dashboard', group: 'Overview', icon: 'home', editable: false },
  // Marketing — finding and keeping customers.
  { key: 'leads', href: '/leads', label: 'Leads', group: 'Marketing', icon: 'leads', editable: true },
  { key: 'customers', href: '/customers', label: 'Customers', group: 'Marketing', icon: 'customers', editable: true },
  { key: 'content', href: '/content', label: 'Content', group: 'Marketing', icon: 'content', editable: true },
  // Operations — running the business day to day.
  { key: 'tasks', href: '/tasks', label: 'Tasks', group: 'Operations', icon: 'tasks', editable: true },
  { key: 'inventory', href: '/inventory', label: 'Inventory', group: 'Operations', icon: 'box', editable: true },
  { key: 'staff', href: '/staff', label: 'Staff / HR', group: 'Operations', icon: 'staff', editable: true },
  { key: 'purchase-orders', href: '/purchase-orders', label: 'Purchase Orders', group: 'Operations', icon: 'cart', editable: true },
  { key: 'documents', href: '/documents', label: 'Documents', group: 'Operations', icon: 'doc', editable: true },
  // Finance — money in, money out, billing and sign-offs.
  { key: 'cash-in', href: '/cash-in', label: 'Cash In', group: 'Finance', icon: 'cashin', editable: true },
  { key: 'cash-out', href: '/cash-out', label: 'Cash Out', group: 'Finance', icon: 'cashout', editable: true },
  { key: 'invoices', href: '/invoices', label: 'Invoices & Quotes', group: 'Finance', icon: 'invoice', editable: true },
  { key: 'payroll', href: '/payroll', label: 'Payroll', group: 'Finance', icon: 'wallet', editable: true },
  { key: 'approvals', href: '/approvals', label: 'Approvals', group: 'Finance', icon: 'approvals', editable: false },
  // Robot — the AI helpers.
  { key: 'employees', href: '/employees', label: 'AI Employees', group: 'Robot', icon: 'robot', editable: false },
  { key: 'vault', href: '/vault', label: 'Vault', group: 'Robot', icon: 'vault', editable: true },
]

/** The how-to guide: every signed-in person can read it, so it is not in the permission list. */
export const GUIDE_TAB: TabDef = { key: 'guide', href: '/guide', label: 'How-to Guide', group: 'Help', icon: 'guide', editable: false }

export const ADMIN_TAB: TabDef = { key: 'admin', href: '/admin', label: 'Admin', group: 'Settings', icon: 'admin', editable: true }

export const TAB_KEYS = TAB_DEFS.map(t => t.key)

/** What the browser is allowed to know about the signed-in user (no hashes, no secrets). */
export type SessionUser = {
  id: number
  username: string
  displayName: string
  isAdmin: boolean
  perms: Record<string, Level>
  mustChangePassword: boolean
  /** Set only for CUSTOMER portal logins: the Customers-tab record they belong to. They see /portal and nothing else. */
  portalCustomerId?: number | null
}

const RANK: Record<Level, number> = { none: 0, view: 1, edit: 2 }

export function levelFor(user: Pick<SessionUser, 'isAdmin' | 'perms' | 'portalCustomerId'> | null, tab: string): Level {
  if (!user) return 'none'
  if (user.portalCustomerId) return 'none' // customers never open business tabs
  if (user.isAdmin) return 'edit'
  if (tab === 'admin') return 'none'
  if (tab === 'guide') return 'view'
  const l = user.perms?.[tab]
  return l === 'view' || l === 'edit' ? l : 'none'
}

export function can(user: Pick<SessionUser, 'isAdmin' | 'perms' | 'portalCustomerId'> | null, tab: string, need: Level): boolean {
  return RANK[levelFor(user, tab)] >= RANK[need]
}

/** Tabs this user may open, in menu order (Admin last, admins only). */
export function visibleTabs(user: SessionUser | null): TabDef[] {
  if (!user || user.portalCustomerId) return []
  const tabs = TAB_DEFS.filter(t => can(user, t.key, 'view'))
  return user.isAdmin ? [...tabs, GUIDE_TAB, ADMIN_TAB] : [...tabs, GUIDE_TAB]
}

/** Clean a perms object from a form: only known tabs, only valid levels, never "edit" on view-only tabs. */
export function sanitizePerms(input: unknown): Record<string, Level> {
  const out: Record<string, Level> = {}
  const src = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  for (const t of TAB_DEFS) {
    const v = src[t.key]
    if (v === 'edit' && t.editable) out[t.key] = 'edit'
    else if (v === 'view' || v === 'edit') out[t.key] = 'view'
  }
  return out
}
