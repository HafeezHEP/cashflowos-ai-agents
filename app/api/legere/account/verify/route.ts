import { isLegereHost } from '@/app/legere/ctx'
import { asLLang } from '@/lib/legere-text'
import { emailFromLink, ensureAccount, sessionCookies } from '@/lib/legere-account'

export const dynamic = 'force-dynamic'

// GET /api/legere/account/verify?t=… — the button in the login email. Logs in and opens the account page.
export async function GET(req: Request) {
  const u = new URL(req.url)
  const host = (req.headers.get('x-forwarded-host') || req.headers.get('host') || '').toLowerCase()
  const proto = req.headers.get('x-forwarded-proto') || (host.startsWith('localhost') ? 'http' : 'https')
  const page = `${proto}://${host}${isLegereHost(host) ? '' : '/legere'}/account`
  const email = emailFromLink(u.searchParams.get('t'))
  const h = new Headers({ 'Cache-Control': 'no-store' })
  if (!email) { h.set('Location', `${page}?expired=1`); return new Response(null, { status: 303, headers: h }) }
  const acct = await ensureAccount(email, asLLang(u.searchParams.get('l')))
  if (!acct) { h.set('Location', `${page}?expired=1`); return new Response(null, { status: 303, headers: h }) }
  for (const c of sessionCookies(email, true)) h.append('Set-Cookie', c)
  h.set('Location', page)
  return new Response(null, { status: 303, headers: h })
}
