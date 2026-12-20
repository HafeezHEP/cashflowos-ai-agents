'use server'

import { revalidatePath } from 'next/cache'
import { supabase } from '@/lib/supabase'
import {
  assertAdmin, countActiveAdmins, endAllSessions, Forbidden, hashPassword, MIN_PASSWORD, normUsername, validUsername,
} from '@/lib/auth'
import { sanitizePerms } from '@/lib/perms'
import { createInvite, INVITE_DAYS } from '@/lib/invites'
import crypto from 'crypto'

type Result = { ok: boolean; message: string; link?: string }
type UserInput = { username?: string; displayName?: string; password?: string; isAdmin?: boolean; perms?: unknown; invite?: boolean }

async function guard<T>(fn: () => Promise<T>): Promise<T | Result> {
  try {
    await assertAdmin()
    return await fn()
  } catch (e) {
    if (e instanceof Forbidden) return { ok: false, message: 'Only Admins can manage users.' }
    console.error('[HEP] admin action failed:', e)
    return { ok: false, message: 'Something went wrong. Try again.' }
  }
}

export async function createUser(input: UserInput): Promise<Result> {
  return guard(async () => {
    const username = normUsername(input.username)
    if (!validUsername(username)) return { ok: false, message: 'Username: 3–32 letters, numbers, dots, dashes or underscores, no spaces.' }
    const invite = !!input.invite
    // With an invite link nobody knows the starting password: it's random and thrown away.
    const password = invite ? crypto.randomBytes(24).toString('base64url') : String(input.password ?? '')
    if (password.length < MIN_PASSWORD) return { ok: false, message: `Temporary password must be at least ${MIN_PASSWORD} characters.` }
    const { data: exists } = await supabase.from('app_users').select('id').eq('username', username).maybeSingle()
    if (exists) return { ok: false, message: `The username "${username}" is already taken.` }
    const isAdmin = !!input.isAdmin
    const { data: created, error } = await supabase.from('app_users').insert({
      username,
      display_name: String(input.displayName ?? '').trim().slice(0, 60) || username,
      password_hash: hashPassword(password),
      is_admin: isAdmin,
      perms: isAdmin ? {} : sanitizePerms(input.perms),
      must_change_password: true,
    }).select('id').single<{ id: number }>()
    if (error || !created) return { ok: false, message: 'Could not create the user. Try again.' }
    revalidatePath('/admin')
    if (invite) {
      const link = await createInvite(created.id, username)
      return { ok: true, message: `User "${username}" created. Send them the invite link below.`, link }
    }
    return { ok: true, message: `User "${username}" created. Give them the temporary password — they'll choose their own when they first sign in.` }
  }) as Promise<Result>
}

export async function updateUser(id: number, input: UserInput): Promise<Result> {
  return guard(async () => {
    const isAdmin = !!input.isAdmin
    const { data: before } = await supabase.from('app_users').select('is_admin, disabled').eq('id', id).maybeSingle<{ is_admin: boolean; disabled: boolean }>()
    if (!before) return { ok: false, message: 'That user no longer exists.' }
    if (before.is_admin && !isAdmin && !before.disabled && (await countActiveAdmins(id)) === 0) {
      return { ok: false, message: "This is the last Admin — make someone else an Admin first, so you can't get locked out." }
    }
    const { error } = await supabase
      .from('app_users')
      .update({
        display_name: String(input.displayName ?? '').trim().slice(0, 60),
        is_admin: isAdmin,
        perms: isAdmin ? {} : sanitizePerms(input.perms),
      })
      .eq('id', id)
    if (error) return { ok: false, message: 'Could not save. Try again.' }
    revalidatePath('/admin')
    return { ok: true, message: 'Saved. Their new access works on their next click.' }
  }) as Promise<Result>
}

export async function resetPassword(id: number, tempPassword: string): Promise<Result> {
  return guard(async () => {
    const password = String(tempPassword ?? '')
    if (password.length < MIN_PASSWORD) return { ok: false, message: `Temporary password must be at least ${MIN_PASSWORD} characters.` }
    const { error } = await supabase
      .from('app_users')
      .update({ password_hash: hashPassword(password), must_change_password: true, failed_logins: 0, locked_until: null })
      .eq('id', id)
    if (error) return { ok: false, message: 'Could not reset. Try again.' }
    await endAllSessions(id)
    revalidatePath('/admin')
    return { ok: true, message: 'Password reset. They are signed out everywhere and must choose a new password at next sign-in.' }
  }) as Promise<Result>
}

/** A fresh one-time link for an existing user (new person, or forgot password). Old links stop working. */
export async function makeInviteLink(id: number): Promise<Result> {
  return guard(async () => {
    const { data: u } = await supabase.from('app_users').select('id, username, disabled, perms').eq('id', id).maybeSingle<{ id: number; username: string; disabled: boolean; perms: any }>()
    if (!u) return { ok: false, message: 'That user no longer exists.' }
    if (u.disabled) return { ok: false, message: 'Switch this account back on first.' }
    const link = await createInvite(u.id, u.username)
    revalidatePath('/admin')
    return { ok: true, message: `New invite link for "${u.username}" — it works once, for ${INVITE_DAYS} days. Their current password keeps working until they use it.`, link }
  }) as Promise<Result>
}

export async function setDisabled(id: number, disabled: boolean): Promise<Result> {
  return guard(async () => {
    const me = await assertAdmin()
    if (disabled && id === me.id) return { ok: false, message: "You can't switch off your own account." }
    const { data: u } = await supabase.from('app_users').select('is_admin').eq('id', id).maybeSingle<{ is_admin: boolean }>()
    if (!u) return { ok: false, message: 'That user no longer exists.' }
    if (disabled && u.is_admin && (await countActiveAdmins(id)) === 0) {
      return { ok: false, message: "This is the last Admin — you can't switch it off." }
    }
    const { error } = await supabase.from('app_users').update({ disabled }).eq('id', id)
    if (error) return { ok: false, message: 'Could not save. Try again.' }
    if (disabled) await endAllSessions(id)
    revalidatePath('/admin')
    return { ok: true, message: disabled ? 'Account switched off — they were signed out.' : 'Account switched back on.' }
  }) as Promise<Result>
}

// Remove every sample (demo) row in one go — rows tagged meta.sample = true.
// Real rows are never touched. Admins only.
export async function deleteSampleData(): Promise<Result> {
  return guard(async () => {
    const { data, error } = await supabase.from('records').delete().eq('meta->>sample', 'true').select('id')
    if (error) return { ok: false, message: 'Could not remove the sample data. Try again.' }
    revalidatePath('/', 'layout')
    return { ok: true, message: `Removed ${data?.length ?? 0} sample rows. Your real data is untouched.` }
  })
}

// ---------- Customer portal logins ----------
// A portal login is an app_users row with perms = { _portal: "<customer record id>" }.
// It is never an Admin and can open nothing except /portal (lib/perms.ts + lib/auth.ts).
export async function createPortalUser(input: { customerId?: number; username?: string; displayName?: string; password?: string }): Promise<Result> {
  return guard(async () => {
    const customerId = Number(input.customerId)
    const { data: cust } = await supabase.from('records').select('id, title, meta').eq('id', customerId).eq('category', 'customer').maybeSingle()
    if (!cust) return { ok: false, message: 'Pick a customer.' }
    const username = normUsername(input.username)
    if (!validUsername(username)) return { ok: false, message: 'Username: 3–32 letters, numbers, dots, dashes or underscores, no spaces.' }
    const password = String(input.password ?? '')
    if (password.length < MIN_PASSWORD) return { ok: false, message: `Temporary password must be at least ${MIN_PASSWORD} characters.` }
    const { data: exists } = await supabase.from('app_users').select('id').eq('username', username).maybeSingle()
    if (exists) return { ok: false, message: `The username "${username}" is already taken.` }
    const { error } = await supabase.from('app_users').insert({
      username,
      display_name: String(input.displayName ?? '').trim().slice(0, 60) || cust.title,
      password_hash: hashPassword(password),
      is_admin: false,
      perms: { _portal: String(cust.id) },
      must_change_password: true,
    })
    if (error) return { ok: false, message: 'Could not create the login. Try again.' }
    revalidatePath('/admin')
    return { ok: true, message: `Portal login "${username}" created for ${cust.meta?.company || cust.title}. Give them the username and temporary password; they choose their own at first sign-in.` }
  }) as Promise<Result>
}
