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
  | 'calendar' | 'bell' | 'leave' | 'clock' | 'receipt' | 'hire' | 'me' | 'meeting'
  | 'social' | 'globe' | 'fund'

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
  { key: 'calendar', href: '/calendar', label: 'Calendar', group: 'Overview', icon: 'calendar', editable: true },
  { key: 'reminders', href: '/reminders', label: 'Reminders', group: 'Overview', icon: 'bell', editable: true },
  // CRM — every person you sell to, from first contact to repeat customer.
  { key: 'leads', href: '/leads', label: 'Pipeline', group: 'CRM', icon: 'leads', editable: true },
  { key: 'customers', href: '/customers', label: 'Customers', group: 'CRM', icon: 'customers', editable: true },
  { key: 'appointments', href: '/appointments', label: 'Appointments', group: 'CRM', icon: 'meeting', editable: true },
  { key: 'unit-trust', href: '/unit-trust', label: 'Unit Trust', group: 'CRM', icon: 'fund', editable: true },
  // Marketing — getting seen, and what your websites bring in.
  { key: 'content', href: '/content', label: 'Content', group: 'Marketing', icon: 'content', editable: true },
  { key: 'social', href: '/social', label: 'Social Accounts', group: 'Marketing', icon: 'social', editable: true },
  { key: 'online-shop', href: '/online-shop', label: 'Online Shop', group: 'Marketing', icon: 'cart', editable: true },
  { key: 'legere', href: '/legere-wear', label: 'Légère Wear', group: 'Marketing', icon: 'cart', editable: true },
  { key: 'websites', href: '/websites', label: 'Websites & Sales Feed', group: 'Marketing', icon: 'globe', editable: true },
  // ERP — running the business day to day: work, stock, buying, papers.
  { key: 'tasks', href: '/tasks', label: 'Tasks', group: 'ERP', icon: 'tasks', editable: true },
  { key: 'inventory', href: '/inventory', label: 'Products & Inventory', group: 'ERP', icon: 'box', editable: true },
  { key: 'purchase-orders', href: '/purchase-orders', label: 'Purchase Orders', group: 'ERP', icon: 'cart', editable: true },
  { key: 'documents', href: '/documents', label: 'Documents', group: 'ERP', icon: 'doc', editable: true },
  // HR — your people.
  { key: 'staff', href: '/staff', label: 'Staff', group: 'HR', icon: 'staff', editable: true },
  { key: 'leave', href: '/leave', label: 'Leave', group: 'HR', icon: 'leave', editable: true },
  { key: 'attendance', href: '/attendance', label: 'Attendance', group: 'HR', icon: 'clock', editable: true },
  { key: 'claims', href: '/claims', label: 'Claims', group: 'HR', icon: 'receipt', editable: true },
  { key: 'hiring', href: '/hiring', label: 'Hiring', group: 'HR', icon: 'hire', editable: true },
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

/** Tabs hidden from the menu until the Admin switches them on (Admin → Modules). Nothing is deleted. */
export const HIDDEN_BY_DEFAULT = ['inventory', 'purchase-orders']

/** "My HR": every signed-in staff member's own page — clock in/out, apply for leave, submit claims. */
export const ME_TAB: TabDef = { key: 'me', href: '/me', label: 'My HR', group: 'HR', icon: 'me', editable: false }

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
  if (tab === 'guide' || tab === 'me') return 'view'
  const l = user.perms?.[tab]
  return l === 'view' || l === 'edit' ? l : 'none'
}

export function can(user: Pick<SessionUser, 'isAdmin' | 'perms' | 'portalCustomerId'> | null, tab: string, need: Level): boolean {
  return RANK[levelFor(user, tab)] >= RANK[need]
}

/** Tabs this user may open, in menu order (Admin last, admins only). `hidden` = modules the Admin switched off. */
export function visibleTabs(user: SessionUser | null, hidden: string[] = HIDDEN_BY_DEFAULT): TabDef[] {
  if (!user || user.portalCustomerId) return []
  const tabs = TAB_DEFS.filter(t => !hidden.includes(t.key) && can(user, t.key, 'view'))
  // "My HR" sits at the end of the HR group (or after the last tab, for staff who see no HR tabs).
  const lastHr = tabs.map(t => t.group).lastIndexOf('HR')
  const at = lastHr >= 0 ? lastHr + 1 : tabs.length
  const withMe = [...tabs.slice(0, at), ME_TAB, ...tabs.slice(at)]
  return user.isAdmin ? [...withMe, GUIDE_TAB, ADMIN_TAB] : [...withMe, GUIDE_TAB]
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
