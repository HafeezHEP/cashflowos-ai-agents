import { NextResponse } from 'next/server'
import { login, SESSION_COOKIE, sessionCookieOptions } from '@/lib/auth'

// Username + password sign-in. On success the server sets an httpOnly session
// cookie (a random token; only its hash is stored). Wrong attempts are counted
// per user and lock the account for 15 minutes after 5 misses.
export const runtime = 'nodejs'

export async function POST(req: Request) {
  const body = await req.json().catch(() => null)
  const username = typeof body?.username === 'string' ? body.username : ''
  const password = typeof body?.password === 'string' ? body.password : ''
  if (!username || !password) {
    return NextResponse.json({ ok: false, reason: 'bad_credentials' }, { status: 400 })
  }

  const result = await login(username, password)
  if (!result.ok) {
    return NextResponse.json({ ok: false, reason: result.reason }, { status: 401 })
  }

  const res = NextResponse.json({ ok: true, mustChange: result.mustChange })
  res.cookies.set(SESSION_COOKIE, result.token, sessionCookieOptions)
  res.cookies.delete('cfo_session') // the old shared-passcode cookie
  return res
}
