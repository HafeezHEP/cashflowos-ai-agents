import 'server-only'
import crypto from 'crypto'
import { cache } from 'react'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { supabase, supabaseConfigured } from './supabase'
import { can, visibleTabs, type Level, type SessionUser } from './perms'

// Personal logins for the web app.
//  • Passwords are stored as scrypt hashes with a random salt — never the password.
//  • The browser holds a random session token in an httpOnly cookie; the database
//    stores only its SHA-256, so a leaked sessions table can't be replayed.
//  • Every page and every change re-checks the user's rights on the SERVER.

export const SESSION_COOKIE = 'hep_session'
const SESSION_DAYS = 30
const MAX_FAILED = 5
const LOCK_MINUTES = 15
export const MIN_PASSWORD = 8

// ---------- passwords ----------
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16)
  const hash = crypto.scryptSync(password, salt, 64)
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, saltB64, hashB64] = (stored || '').split('$')
  if (scheme !== 'scrypt' || !saltB64 || !hashB64) return false
  const expected = Buffer.from(hashB64, 'base64')
  const actual = crypto.scryptSync(password, Buffer.from(saltB64, 'base64'), expected.length)
  return crypto.timingSafeEqual(actual, expected)
}

const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex')

function safeEqual(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest()
  const hb = crypto.createHash('sha256').update(b).digest()
  return crypto.timingSafeEqual(ha, hb)
}

export function normUsername(u: unknown): string {
  return String(u ?? '').trim().toLowerCase()
}
export function validUsername(u: string): boolean {
  return /^[a-z0-9._-]{3,32}$/.test(u)
}

// ---------- DB row → SessionUser ----------
type UserRow = {
  id: number
  username: string
  display_name: string
  password_hash: string
  is_admin: boolean
  perms: Record<string, Level> | null
  must_change_password: boolean
  disabled: boolean
  failed_logins: number
  locked_until: string | null
  last_login_at: string | null
  created_at: string
}

const toSessionUser = (r: UserRow): SessionUser => ({
  id: r.id,
  username: r.username,
  displayName: r.display_name || r.username,
  isAdmin: r.is_admin,
  perms: r.perms ?? {},
  mustChangePassword: r.must_change_password,
  portalCustomerId: portalIdOf(r.perms),
})

/** Customer portal logins carry perms._portal = "<customer record id>". */
export function portalIdOf(perms: Record<string, unknown> | null | undefined): number | null {
  const v = Number((perms as any)?._portal)
  return Number.isInteger(v) && v > 0 ? v : null
}

// ---------- login ----------
export type LoginResult =
  | { ok: true; token: string; mustChange: boolean }
  | { ok: false; reason: 'bad_credentials' | 'locked' | 'disabled' | 'not_configured' }

export async function login(usernameRaw: string, password: string): Promise<LoginResult> {
  if (!supabaseConfigured) return { ok: false, reason: 'not_configured' }
  const username = normUsername(usernameRaw)

  let { data: row } = await supabase.from('app_users').select('*').eq('username', username).maybeSingle<UserRow>()

  // First-ever login: no users exist yet → "admin" + APP_PASSCODE creates the first Admin.
  if (!row && username === 'admin') {
    const { count } = await supabase.from('app_users').select('id', { count: 'exact', head: true })
    const passcode = (process.env.APP_PASSCODE ?? '').trim()
    if ((count ?? 0) === 0 && passcode && safeEqual(password.trim(), passcode)) {
      const { data: created, error } = await supabase
        .from('app_users')
        .insert({
          username: 'admin',
          display_name: 'Admin',
          password_hash: hashPassword(passcode),
          is_admin: true,
          must_change_password: false,
        })
        .select('*')
        .single<UserRow>()
      if (error || !created) return { ok: false, reason: 'bad_credentials' }
      row = created
    }
  }

  if (!row) {
    hashPassword(password) // spend similar time so unknown usernames aren't obvious
    return { ok: false, reason: 'bad_credentials' }
  }
  if (row.locked_until && new Date(row.locked_until) > new Date()) return { ok: false, reason: 'locked' }

  if (!verifyPassword(password, row.password_hash)) {
    const failed = (row.failed_logins ?? 0) + 1
    const lock = failed >= MAX_FAILED
    await supabase
      .from('app_users')
      .update({
        failed_logins: lock ? 0 : failed,
        locked_until: lock ? new Date(Date.now() + LOCK_MINUTES * 60_000).toISOString() : null,
      })
      .eq('id', row.id)
    return { ok: false, reason: lock ? 'locked' : 'bad_credentials' }
  }
  if (row.disabled) return { ok: false, reason: 'disabled' }

  const token = await startSession(row.id)
  await supabase
    .from('app_users')
    .update({ failed_logins: 0, locked_until: null, last_login_at: new Date().toISOString() })
    .eq('id', row.id)
  return { ok: true, token, mustChange: row.must_change_password }
}

/** Make a new sign-in session for a user; returns the token for the cookie. */
export async function startSession(userId: number): Promise<string> {
  const token = crypto.randomBytes(32).toString('base64url')
  await supabase.from('app_sessions').insert({
    token_hash: sha256(token),
    user_id: userId,
    expires_at: new Date(Date.now() + SESSION_DAYS * 86_400_000).toISOString(),
  })
  return token
}

export const sessionCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production' && !!process.env.VERCEL, // HTTPS-only on the live site; this computer's copy runs on plain http
  sameSite: 'lax' as const,
  path: '/',
  maxAge: SESSION_DAYS * 86_400,
}

export async function logoutToken(token: string | undefined) {
  if (token) await supabase.from('app_sessions').delete().eq('token_hash', sha256(token))
}

/** Sign a user out everywhere (used on password change/reset and disable). */
export async function endAllSessions(userId: number, exceptToken?: string) {
  let q = supabase.from('app_sessions').delete().eq('user_id', userId)
  if (exceptToken) q = q.neq('token_hash', sha256(exceptToken))
  await q
}

// ---------- current user (once per request) ----------
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  if (!supabaseConfigured) return null
  const token = (await cookies()).get(SESSION_COOKIE)?.value
  if (!token) return null
  const { data: sess } = await supabase
    .from('app_sessions')
    .select('user_id, expires_at')
    .eq('token_hash', sha256(token))
    .maybeSingle<{ user_id: number; expires_at: string }>()
  if (!sess || new Date(sess.expires_at) < new Date()) return null
  const { data: row } = await supabase.from('app_users').select('*').eq('id', sess.user_id).maybeSingle<UserRow>()
  if (!row || row.disabled) return null
  return toSessionUser(row)
})

export async function currentToken(): Promise<string | undefined> {
  return (await cookies()).get(SESSION_COOKIE)?.value
}

/** For pages: signed in, password already changed. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser()
  if (!user) redirect('/login')
  if (user.mustChangePassword) redirect('/account?first=1')
  return user
}

/** For pages: must be allowed to open this tab, else go to a tab they CAN open. */
export async function requireTab(tab: string, need: Level = 'view'): Promise<SessionUser> {
  const user = await requireUser()
  if (!can(user, tab, need)) redirect(homeFor(user))
  return user
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser()
  if (!user.isAdmin) redirect(homeFor(user))
  return user
}

/** Where to send someone who opens a page they can't see. */
export function homeFor(user: SessionUser): string {
  if (user.portalCustomerId) return '/portal'
  const first = visibleTabs(user)[0]
  return first ? first.href : '/no-access'
}

// ---------- for server actions (throw instead of redirect) ----------
export class Forbidden extends Error {}

export async function assertTab(tab: string, need: Level): Promise<SessionUser> {
  const user = await getCurrentUser()
  if (!user || user.mustChangePassword || !can(user, tab, need)) throw new Forbidden('Not allowed')
  return user
}

export async function assertAdmin(): Promise<SessionUser> {
  const user = await getCurrentUser()
  if (!user || user.mustChangePassword || !user.isAdmin) throw new Forbidden('Admins only')
  return user
}

export async function countActiveAdmins(excludeId?: number): Promise<number> {
  let q = supabase.from('app_users').select('id', { count: 'exact', head: true }).eq('is_admin', true).eq('disabled', false)
  if (excludeId) q = q.neq('id', excludeId)
  const { count } = await q
  return count ?? 0
}

export type AdminUserRow = {
  id: number
  username: string
  displayName: string
  isAdmin: boolean
  perms: Record<string, Level>
  disabled: boolean
  mustChangePassword: boolean
  lastLoginAt: string | null
  createdAt: string
}

export async function listUsers(): Promise<AdminUserRow[]> {
  const { data } = await supabase
    .from('app_users')
    .select('id, username, display_name, is_admin, perms, disabled, must_change_password, last_login_at, created_at')
    .order('created_at', { ascending: true })
  return (data ?? []).filter((r: any) => !portalIdOf(r.perms)).map((r: any) => ({
    id: r.id,
    username: r.username,
    displayName: r.display_name || r.username,
    isAdmin: r.is_admin,
    perms: r.perms ?? {},
    disabled: r.disabled,
    mustChangePassword: r.must_change_password,
    lastLoginAt: r.last_login_at,
    createdAt: r.created_at,
  }))
}

export async function getPasswordHash(userId: number): Promise<string | null> {
  const { data } = await supabase.from('app_users').select('password_hash').eq('id', userId).maybeSingle<{ password_hash: string }>()
  return data?.password_hash ?? null
}
