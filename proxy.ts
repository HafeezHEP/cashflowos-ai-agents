import { NextResponse, type NextRequest } from 'next/server'

// 🔒 The front-door check. If there's no session cookie, go to /login.
// This is only the quick first check: every page and every change then looks the
// session up in the database and checks the user's rights (lib/auth.ts), so a
// made-up cookie gets nowhere.
export function proxy(req: NextRequest) {
  const session = req.cookies.get('hep_session')?.value
  if (session) return NextResponse.next()

  const url = req.nextUrl.clone()
  url.pathname = '/login'
  url.search = ''
  return NextResponse.redirect(url)
}

// Reachable WITHOUT a session cookie:
//   • /login, /api/login      — you can't log in through a locked login page
//   • /api/telegram           — Telegram's webhook (has its own secret-header guard)
//   • /api/cron-daily         — the daily cron (has its own fail-closed Bearer guard)
//   • /manifest.webmanifest, /manifest.json — so Add-to-Home-Screen works
//   • /icons/*, /brand/*, /icon.png, /apple-icon.png, /favicon.ico, /_next/* — static assets
export const config = {
  matcher: [
    '/((?!login|privacy|api/login|api/telegram|api/cron-daily|api/cron-reminders|api/ingest|manifest\\.webmanifest|manifest\\.json|icons|brand|icon\\.png|apple-icon\\.png|_next|favicon\\.ico).*)',
  ],
}
