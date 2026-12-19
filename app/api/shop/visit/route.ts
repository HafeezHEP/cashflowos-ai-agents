import { supabase, supabaseConfigured } from '@/lib/supabase'
import { ipOf, limited, shopSiteId } from '@/lib/shop'

export const dynamic = 'force-dynamic'

// POST /api/shop/visit — the page's beacon: one per browser per day (it remembers
// in localStorage). Adds 1 to today's visitor row for the shop in Websites & Sales Feed.
const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|whatsapp/i

export async function POST(req: Request) {
  if (!supabaseConfigured) return new Response(null, { status: 204 })
  if (BOT.test(req.headers.get('user-agent') || '')) return new Response(null, { status: 204 })
  if (limited('visit:' + ipOf(req), 5)) return new Response(null, { status: 204 })
  const siteId = await shopSiteId()
  if (!siteId) return new Response(null, { status: 204 })
  const day = new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10)
  const { data: rows } = await supabase.from('records').select('id, meta').eq('category', 'traffic')
    .eq('meta->>website_id', String(siteId)).eq('due_date', day).order('id').limit(1)
  if (rows?.[0]) {
    const r = rows[0]
    await supabase.from('records').update({ meta: { ...(r.meta ?? {}), visitors: (Number(r.meta?.visitors) || 0) + 1 } }).eq('id', r.id)
  } else {
    await supabase.from('records').insert({
      category: 'traffic', title: 'HEP Digital Shop visitors', status: 'done', amount: 0, due_date: day,
      meta: { website_id: siteId, visitors: 1, business: 'digital' },
    })
  }
  return new Response(null, { status: 204 })
}
