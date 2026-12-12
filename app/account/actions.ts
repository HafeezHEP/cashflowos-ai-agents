'use server'

import { supabase } from '@/lib/supabase'
import {
  currentToken, endAllSessions, getCurrentUser, getPasswordHash, hashPassword, MIN_PASSWORD, verifyPassword,
} from '@/lib/auth'

export async function changeOwnPassword(current: string, next: string): Promise<{ ok: boolean; message: string }> {
  const user = await getCurrentUser()
  if (!user) return { ok: false, message: 'Please sign in again.' }
  if (typeof next !== 'string' || next.length < MIN_PASSWORD) {
    return { ok: false, message: `New password must be at least ${MIN_PASSWORD} characters.` }
  }
  if (next === current) return { ok: false, message: 'Pick a new password that is different from the old one.' }
  const stored = await getPasswordHash(user.id)
  if (!stored || !verifyPassword(String(current ?? ''), stored)) {
    return { ok: false, message: 'Your current password is not right.' }
  }
  const { error } = await supabase
    .from('app_users')
    .update({ password_hash: hashPassword(next), must_change_password: false })
    .eq('id', user.id)
  if (error) return { ok: false, message: 'Could not save. Try again.' }
  await endAllSessions(user.id, await currentToken()) // sign out other devices
  return { ok: true, message: 'Password changed.' }
}
