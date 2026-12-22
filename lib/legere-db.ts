import 'server-only'
import { supabase, supabaseConfigured } from './supabase'
import { lwRates } from './legere-rates'
import { idrFromMyr, toLwProduct, withBundleStock, spaceOf, offerOf, type LwProduct, type OfferKey } from './legere'

// Légère Wear's database reads (server only).

/** All products. The Rupiah price always follows the RM price at the live rate (shop, cart and checkout alike). */
export async function lwProducts(): Promise<LwProduct[]> {
  if (!supabaseConfigured) return []
  const [{ data }, rates] = await Promise.all([
    supabase.from('records').select('id,title,status,amount,meta').eq('category', 'lw_product').order('id'),
    lwRates(),
  ])
  return withBundleStock((data || []).map(toLwProduct)).map(p => ({ ...p, idr: idrFromMyr(p.myr, rates) }))
}
/** Live products. On a local preview (LW_PREVIEW_HIDDEN=1) hidden ones show too, to check them before they go live. */
export const lwLiveProducts = async () => (await lwProducts()).filter(p => p.status === 'live' || process.env.LW_PREVIEW_HIDDEN === '1')
export async function lwProductBySlug(slug: string): Promise<LwProduct | null> {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null
  return (await lwLiveProducts()).find(p => p.slug === slug) || null
}

/** Taken places per "date|slot|space" for the next weeks (requested or paid bookings). */
export async function takenPlaces(fromDate: string): Promise<Record<string, number>> {
  if (!supabaseConfigured) return {}
  const { data } = await supabase.from('records').select('meta,status,created_at').eq('category', 'lw_booking')
    .in('status', ['requested', 'pending', 'paid']).gte('due_date', fromDate)
  const stale = Date.now() - 65 * 60_000 // an unpaid payment page lasts 1 hour
  const out: Record<string, number> = {}
  for (const r of data || []) {
    const m = r.meta || {}
    if (r.status === 'pending' && Date.parse(r.created_at) < stale) continue
    const o = offerOf(m.offer)
    if (!o?.needsSlot || !m.date || !m.slot) continue
    const k = `${m.date}|${m.slot}|${spaceOf(o.key as OfferKey)}`
    out[k] = (out[k] || 0) + 1
  }
  return out
}
