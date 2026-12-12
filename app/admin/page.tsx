import { requireAdmin, listUsers } from '@/lib/auth'
import { TAB_DEFS } from '@/lib/perms'
import AdminUsers from './AdminUsers'
import SampleData from './SampleData'
import { supabase, supabaseConfigured } from '@/lib/supabase'

export const dynamic = 'force-dynamic'

// The Admin tab: manage who can sign in and which tabs they can view or edit.
export default async function Admin() {
  const me = await requireAdmin()
  const users = await listUsers()
  const { count: sampleCount } = supabaseConfigured
    ? await supabase.from('records').select('id', { count: 'exact', head: true }).eq('meta->>sample', 'true')
    : { count: 0 }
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
      <AdminUsers users={users} tabs={TAB_DEFS} meId={me.id} />
      <SampleData count={sampleCount ?? 0} />
    </>
  )
}
