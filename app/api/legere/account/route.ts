import { isEmail } from '@/lib/email'
import { ipOf, limited } from '@/lib/shop'
import { supabaseConfigured } from '@/lib/supabase'
import { asLLang } from '@/lib/legere-text'
import { clean, cookieOf, countryOf } from '@/lib/legere-http'
import { ACCT_COOKIE, emailFromSession, getAccount, linkToken, logoutCookies, sendLoginEmail, updateAccount } from '@/lib/legere-account'

export const dynamic = 'force-dynamic'

const json = (b: unknown, status = 200, setCookies: string[] = []) => {
  const h = new Headers({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  for (const c of setCookies) h.append('Set-Cookie', c)
  return new Response(JSON.stringify(b), { status, headers: h })
}
const me = (req: Request) => emailFromSession(cookieOf(req, ACCT_COOKIE))

// GET /api/legere/account — the logged-in buyer's saved details (to fill in checkout), or { in: false }.
export async function GET(req: Request) {
  const email = me(req)
  if (!email || !supabaseConfigured) return json({ in: false })
  const a = await getAccount(email)
  if (!a) return json({ in: false })
  return json({ in: true, email: a.email, name: a.name, phone: a.phone, address: a.address, wish: a.wish })
}

// POST /api/legere/account — { action: 'login' | 'logout' | 'save' | 'wish', ... }
export async function POST(req: Request) {
  if (!supabaseConfigured) return json({ ok: false }, 503)
  const text = await req.text().catch(() => '')
  if (text.length > 6000) return json({ ok: false }, 413)
  let b: Record<string, any>
  try { b = JSON.parse(text) } catch { return json({ ok: false }, 400) }

  if (b.action === 'login') {
    const email = clean(b.email, 200).toLowerCase()
    if (clean(b.website, 100)) return json({ ok: true }) // a bot filled the hidden field
    if (!isEmail(email)) return json({ ok: false, error: 'email' }, 400)
    if (limited('lwal:' + ipOf(req), 5) || limited('lwae:' + email, 3)) return json({ ok: false, error: 'wait' }, 429)
    const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || ''
    const proto = req.headers.get('x-forwarded-proto') || (host.startsWith('localhost') ? 'http' : 'https')
    const link = `${proto}://${host}/api/legere/account/verify?t=${encodeURIComponent(linkToken(email))}&l=${asLLang(b.lang)}`
    const sent = await sendLoginEmail(email, link, asLLang(b.lang))
    // On a local test there is no email service: show the link instead.
    if (!sent && process.env.NODE_ENV !== 'production') return json({ ok: true, devLink: link })
    return sent ? json({ ok: true }) : json({ ok: false, error: 'send' }, 502)
  }

  if (b.action === 'logout') return json({ ok: true }, 200, logoutCookies())

  const email = me(req)
  if (!email) return json({ ok: false, error: 'login' }, 401)
  if (limited('lwas:' + ipOf(req), 30)) return json({ ok: false }, 429)

  if (b.action === 'save') {
    const a = b.address || {}
    const address = { line1: clean(a.line1, 160), line2: clean(a.line2, 160), city: clean(a.city, 80), state: clean(a.state, 80), postcode: clean(a.postcode, 12), country: countryOf(req) }
    const phone = clean(b.phone, 20)
    if (phone && !/^[0-9+()\-.\s]{8,20}$/.test(phone)) return json({ ok: false, error: 'phone' }, 400)
    const ok = await updateAccount(email, { name: clean(b.name, 100), phone, address: address.line1 ? address : null })
    return json({ ok }, ok ? 200 : 500)
  }

  if (b.action === 'wish') {
    const wish = (Array.isArray(b.wish) ? b.wish : []).map((s: unknown) => String(s)).filter((s: string) => /^[a-z0-9-]{1,80}$/.test(s))
    const ok = await updateAccount(email, { wish: [...new Set<string>(wish)].slice(0, 60) })
    return json({ ok }, ok ? 200 : 500)
  }
  return json({ ok: false }, 400)
}
