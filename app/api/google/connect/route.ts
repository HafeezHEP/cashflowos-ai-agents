import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { authUrl, googleEnv, newState, originFrom, STATE_COOKIE } from '@/lib/google-calendar'

// Step 1 of "Connect Google Calendar" (Admins only): send the browser to Google's
// consent screen. A random `state` goes along, and a signed copy is kept in a short
// cookie so the callback can prove the answer is for a request WE started (CSRF).

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const origin = originFrom(req.headers, req.url)
  const user = await getCurrentUser()
  if (!user || !user.isAdmin || user.mustChangePassword) return NextResponse.redirect(`${origin}/login`)
  if (!googleEnv().ready) return NextResponse.redirect(`${origin}/calendar?google=error&msg=${encodeURIComponent('Google keys are not set up yet')}`)

  const { state, cookie } = newState()
  const res = NextResponse.redirect(authUrl(origin, state))
  res.cookies.set(STATE_COOKIE, cookie, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/api/google',
    maxAge: 600,
  })
  return res
}
