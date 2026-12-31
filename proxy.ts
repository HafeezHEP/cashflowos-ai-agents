import { NextResponse, type NextRequest } from 'next/server'
import { asLang, LANG_COOKIE } from '@/lib/shop-text'

// 🔒 The front-door check. If there's no session cookie, go to /login.
// This is only the quick first check: every page and every change then looks the
// session up in the database and checks the user's rights (lib/auth.ts), so a
// made-up cookie gets nowhere.
export function proxy(req: NextRequest) {
  // 🛍️ The public shop. On shop.highendpoint.com every page is the shop (served from
  // /shop/…); on the dashboard's own address /shop/… is public too. Shop pages carry
  // an x-hep-shop header so the root layout draws no dashboard menus around them.
  const host = (req.headers.get('host') || '').toLowerCase()
  const path = req.nextUrl.pathname
  const shopHost = host.startsWith('shop.')
  const isShopPath = path === '/shop' || path.startsWith('/shop/')
  if (path.startsWith('/api/shop/') || path.startsWith('/api/legere/')) return NextResponse.next()

  // 👟 Légère Wear, the women's sportswear store. On its own address (legerewear.com)
  // every page is served from /legere/…; on the dashboard's address /legere/… is public.
  const legereHost = /(^|\.)legerewear\.|^legere\./.test(host)
  const isLegerePath = path === '/legere' || path.startsWith('/legere/')
  if (legereHost || isLegerePath) {
    const headers = new Headers(req.headers)
    headers.set('x-hep-shop', '1')
    // /en/…, /ms/… and /id/… are the same pages in a fixed language, one address each for Google.
    const [, lang, rest] = /^(?:\/legere)?(?:\/(en|ms|id)(?=\/|$))?(.*)$/.exec(path)!
    headers.delete('x-lw-lang')
    if (lang) headers.set('x-lw-lang', lang)
    headers.set('x-lw-path', rest === '/' ? '' : rest)
    if (lang || !isLegerePath) {
      const url = req.nextUrl.clone()
      url.pathname = '/legere' + (rest === '/' ? '' : rest)
      return NextResponse.rewrite(url, { request: { headers } })
    }
    return NextResponse.next({ request: { headers } })
  }
  if (shopHost || isShopPath) {
    // /ms/… is the same page in BM, so Google can list it. Other addresses follow the visitor's pick, else their browser.
    const [, ms, rest] = /^(?:\/shop(?=\/|$))?(?:\/(ms)(?=\/|$))?(.*)$/.exec(path)!
    const page = rest === '/' ? '' : rest
    // A link ending in ?lang=ms (used in BM posts) goes to the BM address; ?lang=en to the plain one.
    const lang = req.nextUrl.searchParams.get('lang')
    // WhatsApp, Facebook etc. keep no cookies when they read a link for its preview, so they get the page straight away.
    const previewBot = /whatsapp|facebookexternalhit|facebot|telegrambot|twitterbot|linkedinbot/i.test(req.headers.get('user-agent') || '')
    if ((lang === 'ms' || lang === 'en') && !previewBot) {
      const url = req.nextUrl.clone()
      url.searchParams.delete('lang')
      url.pathname = `${isShopPath ? '/shop' : ''}${lang === 'ms' ? '/ms' : ''}${page}` || '/'
      const res = NextResponse.redirect(url)
      res.cookies.set(LANG_COOKIE, lang, { path: '/', maxAge: 31536000, sameSite: 'lax' })
      return res
    }
    const headers = new Headers(req.headers)
    headers.set('x-hep-shop', '1')
    const want = ms || lang || req.cookies.get(LANG_COOKIE)?.value || (req.headers.get('accept-language') || '').slice(0, 2).toLowerCase()
    headers.set('x-lw-lang', asLang(want)) // the root layout's <html lang> and app/shop/ctx.ts read this
    headers.set('x-hep-path', page)
    if (ms || !isShopPath) {
      const url = req.nextUrl.clone()
      url.pathname = '/shop' + page
      return NextResponse.rewrite(url, { request: { headers } })
    }
    return NextResponse.next({ request: { headers } })
  }

  const session = req.cookies.get('hep_session')?.value
  if (session) return NextResponse.next()

  const url = req.nextUrl.clone()
  url.pathname = '/login'
  url.search = ''
  return NextResponse.redirect(url)
}

// Reachable WITHOUT a session cookie:
//   • /login, /api/login      — you can't log in through a locked login page
//   • /invite/*               — a one-time invite link where a new user picks their password
//   • /api/telegram           — Telegram's webhook (has its own secret-header guard)
//   • /api/cron-daily         — the daily cron (has its own fail-closed Bearer guard)
//   • /manifest.webmanifest, /manifest.json — so Add-to-Home-Screen works
//   • /shop/*, /api/shop/* and everything on shop.* — the public shop (see above)
//   • /legere/*, /api/legere/* and everything on legerewear.* — Légère Wear (see above)
//   • /icons/*, /brand/*, /icon.png, /apple-icon.png, /favicon.ico, /_next/* — static assets
export const config = {
  matcher: [
    '/((?!login|invite|privacy|api/login|api/telegram|api/cron-daily|api/cron-reminders|api/ingest|manifest\\.webmanifest|manifest\\.json|icons|brand|icon\\.png|apple-icon\\.png|_next|favicon\\.ico).*)',
  ],
}
