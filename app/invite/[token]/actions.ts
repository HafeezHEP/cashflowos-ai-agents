'use server'

import { cookies } from 'next/headers'
import { supabase } from '@/lib/supabase'
import { endAllSessions, hashPassword, MIN_PASSWORD, SESSION_COOKIE, sessionCookieOptions, startSession } from '@/lib/auth'
import { cancelInvites, findInvite } from '@/lib/invites'

type Result = { ok: true } | { ok: false; message: string }

/** The new person picks their password on the invite link, and is signed straight in. */
export async function acceptInvite(token: string, password: string, again: string): Promise<Result> {
  try {
    const inv = await findInvite(String(token ?? ''))
    if (!inv) return { ok: false, message: 'This link has expired or was already used. Ask for a new one. · Tautan ini sudah kedaluwarsa atau sudah dipakai. Minta tautan baru.' }
    const pw = String(password ?? '')
    if (pw.length < MIN_PASSWORD) return { ok: false, message: `Use at least ${MIN_PASSWORD} characters. · Minimal ${MIN_PASSWORD} karakter.` }
    if (pw !== String(again ?? '')) return { ok: false, message: "The two passwords don't match. · Kedua kata sandi tidak sama." }

    const { error } = await supabase
      .from('app_users')
      .update({ password_hash: hashPassword(pw), must_change_password: false, failed_logins: 0, locked_until: null })
      .eq('id', inv.userId)
    if (error) return { ok: false, message: 'Something went wrong. Try again. · Terjadi kesalahan. Coba lagi.' }

    await cancelInvites(inv.userId) // the link works once
    await endAllSessions(inv.userId)
    const session = await startSession(inv.userId)
    await supabase.from('app_users').update({ last_login_at: new Date().toISOString() }).eq('id', inv.userId)
    ;(await cookies()).set(SESSION_COOKIE, session, sessionCookieOptions)
    return { ok: true }
  } catch (e) {
    console.error('[HEP] invite accept failed:', e)
    return { ok: false, message: 'Something went wrong. Try again. · Terjadi kesalahan. Coba lagi.' }
  }
}
