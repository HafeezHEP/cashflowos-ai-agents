import { requireAdmin, listUsers } from '@/lib/auth'
import { TAB_DEFS } from '@/lib/perms'
import AdminUsers from './AdminUsers'
import { openInviteUserIds } from '@/lib/invites'
import SampleData from './SampleData'
import { BusinessNames, Modules } from './BusinessSettings'
import { getSettings } from '@/lib/settings'
import PortalLogins, { type PortalCustomer, type PortalUser } from './PortalLogins'
import { portalIdOf } from '@/lib/auth'
import { supabase, supabaseConfigured } from '@/lib/supabase'

export const dynamic = 'force-dynamic'

// The Admin tab: manage who can sign in and which tabs they can view or edit.
export default async function Admin() {
  const me = await requireAdmin()
  const users = await listUsers()
  const invited = [...(await openInviteUserIds())]
  // Customer portal: the customers you can give a login to, and the logins that exist.
  const [{ data: custRows }, { data: allUsers }] = await Promise.all([
    supabase.from('records').select('id, title, meta').eq('category', 'customer').order('title'),
    supabase.from('app_users').select('id, username, display_name, perms, disabled, last_login_at'),
  ])
  const customers: PortalCustomer[] = (custRows ?? []).map(c => ({ id: c.id, name: c.title, company: String(c.meta?.company || c.title) }))
  const portalUsers: PortalUser[] = (allUsers ?? [])
    .filter(u => portalIdOf(u.perms))
    .map(u => ({
      id: u.id, username: u.username, displayName: u.display_name || u.username, disabled: u.disabled, lastLoginAt: u.last_login_at,
      customer: customers.find(c => c.id === portalIdOf(u.perms))?.company ?? 'Customer removed',
    }))
  const { count: sampleCount } = supabaseConfigured
    ? await supabase.from('records').select('id', { count: 'exact', head: true }).eq('meta->>sample', 'true')
    : { count: 0 }
  const settings = await getSettings()
  const active = users.filter(u => !u.disabled).length
  const admins = users.filter(u => u.isAdmin && !u.disabled).length

  return (
    <>
      <h1 className="ph">Admin</h1>
      <p className="cap">Manage who can sign in, and what each person can see and change.</p>
      <div className="grid">
        <div className="stat"><p className="l">Users</p><p className="v">{users.length}</p></div>
        <div className="stat"><p className="l">Active</p><p className="v">{active}</p></div>
        <div className="stat"><p className="l">Admins</p><p className="v">{admins}</p></div>
      </div>
      <AdminUsers users={users} tabs={TAB_DEFS} meId={me.id} invited={invited} />
      <BusinessNames names={settings.businessNames} />
      <Modules tabs={TAB_DEFS} hidden={settings.hiddenTabs} />
      <PortalLogins customers={customers} users={portalUsers} />
      <SampleData count={sampleCount ?? 0} />
    </>
  )
}
