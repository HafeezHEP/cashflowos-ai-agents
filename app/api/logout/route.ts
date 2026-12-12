import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { logoutToken, SESSION_COOKIE } from '@/lib/auth'

export const runtime = 'nodejs'

export async function POST() {
  const jar = await cookies()
  await logoutToken(jar.get(SESSION_COOKIE)?.value)
  const res = NextResponse.json({ ok: true })
  res.cookies.delete(SESSION_COOKIE)
  return res
}
