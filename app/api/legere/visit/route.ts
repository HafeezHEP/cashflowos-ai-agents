import { supabase, supabaseConfigured } from '@/lib/supabase'
import { ipOf, limited } from '@/lib/shop'
import { asFrom } from '@/lib/legere-visits'

export const dynamic = 'force-dynamic'

// POST /api/legere/visit — the page's beacon: one per browser per day. The body is only where the
// visit came from. Adds 1 to today's row (category 'traffic', meta.list 'legere_visits').
const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|whatsapp/i
const done = () => new Response(null, { status: 204 })

export async function POST(req: Request) {
  if (!supabaseConfigured || BOT.test(req.headers.get('user-agent') || '') || limited('lwvisit:' + ipOf(req), 5)) return done()
  const from = asFrom((await req.text().catch(() => '')).slice(0, 20)) ?? 'direct'
  const day = new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10)
  const { data: rows, error } = await supabase.from('records').select('id, meta').eq('category', 'traffic')
    .eq('meta->>list', 'legere_visits').eq('due_date', day).order('id').limit(1)
  if (error) return done()
  // shortcut: read then write, so two visits in the same instant can count as one; use a database counter if traffic grows
  const m = rows[0]?.meta ?? { list: 'legere_visits', business: 'store' }
  const meta = { ...m, visitors: (Number(m.visitors) || 0) + 1, from: { ...m.from, [from]: (Number(m.from?.[from]) || 0) + 1 } }
  if (rows[0]) await supabase.from('records').update({ meta }).eq('id', rows[0].id)
  else await supabase.from('records').insert({ category: 'traffic', title: 'Légère Wear visitors', status: 'done', amount: 0, due_date: day, meta })
  return done()
}
