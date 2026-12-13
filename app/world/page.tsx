import { redirect } from 'next/navigation'
import { getRecords } from '@/lib/records'
import { supabase, supabaseConfigured } from '@/lib/supabase'
import { requireUser, homeFor } from '@/lib/auth'
import { can } from '@/lib/perms'
import { AGENTS } from '@/agents/registry'
import { buildWorld } from '@/lib/world-data'
import { todayMYT } from '@/lib/brief'
import { getSettings } from '@/lib/settings'
import WorldView from '@/app/_components/world/WorldView'

export const dynamic = 'force-dynamic'

async function counts(): Promise<{ waiting: number; runs7d: number }> {
  if (!supabaseConfigured) return { waiting: 0, runs7d: 0 }
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString()
  const [w, r] = await Promise.all([
    supabase.from('agent_actions').select('id', { count: 'exact', head: true }).eq('status', 'proposed'),
    supabase.from('agent_runs').select('id', { count: 'exact', head: true }).gte('started_at', since),
  ])
  return { waiting: w.count ?? 0, runs7d: r.count ?? 0 }
}

// The 3D World view of the Dashboard (the Classic view lives at "/").
export default async function WorldPage() {
  const user = await requireUser()
  if (!can(user, 'dashboard', 'view')) redirect(homeFor(user))
  const [rows, c, settings] = await Promise.all([getRecords(), counts(), getSettings()])
  // Modules the Admin switched off are left out of the islands too.
  const { districts, shape } = buildWorld(user, rows, todayMYT(), { ...c, robots: AGENTS.length, hiddenTabs: settings.hiddenTabs })

  const now = new Date()
  const hour = Number(now.toLocaleString('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kuala_Lumpur' }))
  const hello = `${hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'}, ${user.displayName || user.username}`
  const date = now.toLocaleDateString('en-MY', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kuala_Lumpur' })

  return <WorldView districts={districts} shape={shape} hello={hello} date={date} />
}
