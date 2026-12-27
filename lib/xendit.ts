import 'server-only'
import { timingSafeEqual } from 'crypto'

// Xendit Payment Sessions (hosted payment page) — plain fetch, no library.
// Two accounts, one per side of the Légère partnership:
//   'id' = Indonesia (Afrilla): XENDIT_ID_SECRET_KEY + XENDIT_ID_CALLBACK_TOKEN — Rupiah, Indonesian buyers + the studio
//   'my' = Malaysia (you):      XENDIT_MY_SECRET_KEY + XENDIT_MY_CALLBACK_TOKEN — RM, Malaysian + Singapore buyers
// Until the 'id' keys exist, Indonesian shop orders are paid by card on 'my' (see payAccount).
// Test keys start with xnd_development_ (no real money moves). Docs: https://docs.xendit.co/apidocs/create-session.md
// LEGERE_XENDIT_MOCK=1 (only on this computer, never on Vercel) fakes a paid session for testing.

export type Side = 'id' | 'my'
const env = (side: Side, k: 'SECRET_KEY' | 'CALLBACK_TOKEN') => process.env[`XENDIT_${side.toUpperCase()}_${k}`]?.trim() || ''
const mock = () => process.env.LEGERE_XENDIT_MOCK === '1'
export const xenditReady = (side: Side) => mock() || !!env(side, 'SECRET_KEY')
/** The account that takes the money for a seller. Adding the Indonesian keys switches Indonesia back by itself. */
export const payAccount = (side: Side): Side => (side === 'id' && !xenditReady('id') ? 'my' : side)
export const xenditTestMode = (side: Side) => mock() || env(side, 'SECRET_KEY').startsWith('xnd_development_')

const auth = (side: Side) => 'Basic ' + Buffer.from(env(side, 'SECRET_KEY') + ':').toString('base64')

export type SessionItem = { reference_id: string; type: 'PHYSICAL_PRODUCT' | 'PHYSICAL_SERVICE' | 'FEE'; name: string; net_unit_amount: number; quantity: number; category: string }

// Xendit only accepts https return addresses. The live site is https already; this
// computer's test copy runs on http://localhost, so give Xendit the https spelling.
const httpsOnly = (u: string) => u.replace(/^http:\/\/(localhost|127\.0\.0\.1)\b/, 'https://$1')

/** Create a hosted payment page. Returns its id and link, or null on failure. */
export async function createSession(side: Side, s: {
  ref: string; amount: number; currency: 'IDR' | 'MYR'; country: 'ID' | 'MY'; description: string; locale: string
  customer: { name: string; email?: string; phone?: string }; items?: SessionItem[]; channels?: string[]; successUrl: string; cancelUrl: string
}): Promise<{ id: string; url: string } | null> {
  if (mock()) return { id: 'ps-mock' + s.ref.toLowerCase().replace(/[^a-z0-9]/g, '').padEnd(20, '0').slice(0, 20), url: s.successUrl }
  const [given, ...rest] = s.customer.name.trim().split(/\s+/)
  const body = {
    reference_id: s.ref, session_type: 'PAY', mode: 'PAYMENT_LINK', capture_method: 'AUTOMATIC',
    amount: s.amount, currency: s.currency, country: s.country, locale: s.locale,
    description: s.description.slice(0, 1000),
    customer: {
      type: 'INDIVIDUAL', reference_id: ('c-' + (s.customer.email || s.customer.phone || s.ref)).slice(0, 60),
      email: s.customer.email && s.customer.email.length <= 50 ? s.customer.email : undefined,
      mobile_number: s.customer.phone && /^\+[1-9]\d{7,14}$/.test(s.customer.phone) ? s.customer.phone : undefined,
      individual_detail: { given_names: given || 'Customer', surname: rest.join(' ') || undefined },
    },
    items: s.items, allowed_payment_channels: s.channels,
    success_return_url: httpsOnly(s.successUrl), cancel_return_url: httpsOnly(s.cancelUrl),
    expires_at: new Date(Date.now() + 60 * 60_000).toISOString(),
  }
  try {
    const res = await fetch('https://api.xendit.co/sessions', {
      method: 'POST', headers: { Authorization: auth(side), 'Content-Type': 'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(12000),
    })
    const j = await res.json().catch(() => ({}))
    if (!res.ok || !j.payment_session_id || !j.payment_link_url) {
      console.error('[XENDIT] create session failed:', res.status, j?.error_code, j?.message)
      return null
    }
    return { id: String(j.payment_session_id), url: String(j.payment_link_url) }
  } catch (e) {
    console.error('[XENDIT] create session threw:', e)
    return null
  }
}

/** Ask Xendit for a session's state (never trust the browser or the webhook body alone). */
export async function sessionStatus(side: Side, id: string): Promise<{ status: 'ACTIVE' | 'COMPLETED' | 'EXPIRED' | 'CANCELED' | 'UNKNOWN'; ref?: string; amount?: number; currency?: string }> {
  if (!/^ps-[a-z0-9]{24}$/i.test(id)) return { status: 'UNKNOWN' }
  if (mock() && id.startsWith('ps-mock')) return { status: 'COMPLETED' }
  try {
    const res = await fetch(`https://api.xendit.co/sessions/${id}`, { headers: { Authorization: auth(side) }, signal: AbortSignal.timeout(10000) })
    if (!res.ok) return { status: 'UNKNOWN' }
    const j = await res.json()
    const st = ['ACTIVE', 'COMPLETED', 'EXPIRED', 'CANCELED'].includes(j.status) ? j.status : 'UNKNOWN'
    return { status: st, ref: j.reference_id, amount: Number(j.amount), currency: j.currency }
  } catch {
    return { status: 'UNKNOWN' }
  }
}

/** Webhooks carry x-callback-token; it must equal the token from that account's dashboard. */
export function callbackOk(side: Side, token: string | null): boolean {
  const want = env(side, 'CALLBACK_TOKEN')
  if (!want || !token) return false
  const a = Buffer.from(want), b = Buffer.from(token)
  return a.length === b.length && timingSafeEqual(a, b)
}
