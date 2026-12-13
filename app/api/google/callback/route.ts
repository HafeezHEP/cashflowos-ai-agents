import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { getCurrentUser } from '@/lib/auth'
import { checkState, exchangeCode, googleEnv, originFrom, STATE_COOKIE } from '@/lib/google-calendar'

// Step 2 of "Connect Google Calendar": Google sends the Admin back here with a one-time
// code. We check the signed state cookie, swap the code for a refresh token, and keep
// it in the private app_secrets table (name 'google_refresh_token').
// Register this exact address in Google Cloud: <your site>/api/google/callback

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const url = new URL(req.url)
  const origin = originFrom(req.headers, req.url)
  const back = (q: string) => {
    const res = NextResponse.redirect(`${origin}/calendar?${q}`)
    res.cookies.set(STATE_COOKIE, '', { path: '/api/google', maxAge: 0 })
    return res
  }

  const user = await getCurrentUser()
  if (!user || !user.isAdmin || user.mustChangePassword) return NextResponse.redirect(`${origin}/login`)
  if (!googleEnv().ready) return back('google=error&msg=' + encodeURIComponent('Google keys are not set up yet'))

  const jar = await cookies()
  if (!checkState(url.searchParams.get('state'), jar.get(STATE_COOKIE)?.value)) {
    return back('google=error&msg=' + encodeURIComponent('the sign-in took too long or came from somewhere else'))
  }
  const gErr = url.searchParams.get('error')
  if (gErr) return back('google=error&msg=' + encodeURIComponent(gErr === 'access_denied' ? 'access was not allowed' : gErr.slice(0, 60)))
  const code = url.searchParams.get('code')
  if (!code) return back('google=error')

  const r = await exchangeCode(code, origin)
  return back(r.ok ? 'google=connected' : 'google=error&msg=' + encodeURIComponent(r.message.slice(0, 160)))
}
