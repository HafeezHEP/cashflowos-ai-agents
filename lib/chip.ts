import 'server-only'
import { supabase } from './supabase'

// CHIP Collect (chip-in.asia): the shop's second payment gateway, next to ToyyibPay.
// Env (Vercel): CHIP_SECRET_KEY, CHIP_BRAND_ID. Test and live keys look the same;
// a test key only makes test purchases.
// Which gateway new orders use: records row category 'setting', title 'shop_payments',
// meta.gateway = 'chip' | 'toyyibpay'. With no row, CHIP is used whenever its keys exist.

const API = 'https://gate.chip-in.asia/api/v1'

export const chipReady = () => !!process.env.CHIP_SECRET_KEY?.trim() && !!process.env.CHIP_BRAND_ID?.trim()

const headers = () => ({ Authorization: `Bearer ${process.env.CHIP_SECRET_KEY!.trim()}`, 'Content-Type': 'application/json' })

export const isChipId = (s: unknown): s is string => typeof s === 'string' && /^[0-9a-f-]{20,40}$/i.test(s)

export type Gateway = 'chip' | 'toyyibpay'

/** The gateway new orders should use (falls back to whichever one has keys). */
export async function activeGateway(toyyibReady: boolean): Promise<Gateway | null> {
  const { data } = await supabase.from('records').select('meta').eq('category', 'setting').eq('title', 'shop_payments').maybeSingle<{ meta: Record<string, any> | null }>()
  const want = data?.meta?.gateway
  if (want === 'toyyibpay' && toyyibReady) return 'toyyibpay'
  if (want === 'chip' && chipReady()) return 'chip'
  if (chipReady()) return 'chip'
  return toyyibReady ? 'toyyibpay' : null
}

/** Opens a CHIP purchase. Returns its id and the page to send the buyer to. */
export async function createPurchase(o: {
  ref: string; product: string; amount: number; name: string; email: string; returnUrl: string; callbackUrl: string
}): Promise<{ id: string; url: string } | null> {
  const body = {
    brand_id: process.env.CHIP_BRAND_ID!.trim(),
    reference: o.ref,
    client: { email: o.email, full_name: o.name.slice(0, 128) },
    purchase: { currency: 'MYR', products: [{ name: o.product.slice(0, 256), price: Math.round(o.amount * 100) }] },
    success_redirect: o.returnUrl,
    failure_redirect: o.returnUrl,
    cancel_redirect: o.returnUrl,
    // CHIP refuses callback URLs with a port (e.g. a local preview), so skip it there;
    // the thank-you page still checks the purchase itself.
    ...(/^https?:\/\/[^/:]+(\/|$)/.test(o.callbackUrl) && !/localhost|127\.0\.0\.1/.test(o.callbackUrl) ? { success_callback: o.callbackUrl } : {}),
    send_receipt: false,
  }
  try {
    const res = await fetch(`${API}/purchases/`, { method: 'POST', headers: headers(), body: JSON.stringify(body), signal: AbortSignal.timeout(12000) })
    const j = await res.json().catch(() => null) as { id?: unknown; checkout_url?: unknown } | null
    if (res.ok && isChipId(j?.id) && typeof j?.checkout_url === 'string' && j.checkout_url.startsWith('https://')) {
      return { id: j.id, url: j.checkout_url }
    }
    console.error('[SHOP] CHIP createPurchase failed:', res.status, JSON.stringify(j).slice(0, 300))
    return null
  } catch (e) {
    console.error('[SHOP] CHIP createPurchase threw:', e)
    return null
  }
}

/**
 * Ask CHIP itself whether a purchase was paid (never trust the browser or the
 * callback alone): 'paid' only for our own reference and the right amount.
 */
export async function purchaseStatus(id: string, ref: string, amount: number): Promise<'paid' | 'failed' | 'pending' | 'unknown'> {
  if (!isChipId(id) || !chipReady()) return 'unknown'
  try {
    const res = await fetch(`${API}/purchases/${id}/`, { headers: headers(), signal: AbortSignal.timeout(10000) })
    if (!res.ok) return 'unknown'
    const p = await res.json().catch(() => null) as { status?: string; reference?: string; purchase?: { total?: number; currency?: string } } | null
    if (!p || p.reference !== ref) return 'unknown'
    const rightAmount = Number(p.purchase?.total) === Math.round(amount * 100) && (p.purchase?.currency ?? 'MYR') === 'MYR'
    if (p.status === 'paid' && rightAmount) return 'paid'
    if (p.status === 'error' || p.status === 'blocked' || p.status === 'expired' || p.status === 'cancelled') return 'failed'
    return 'pending'
  } catch {
    return 'unknown'
  }
}
