import 'server-only'
import crypto from 'crypto'
import { supabase } from './supabase'

// One-time invite links: an Admin makes a link, sends it to the new person, and they
// pick their own password on it — nobody else ever sees or types that password.
//  • The link holds a random token; the database keeps only its SHA-256.
//  • A link works once and for INVITE_DAYS days. Making a new link for the same
//    person cancels the old one.
//  • Stored as a `records` row with category 'user_invite'.

export const INVITE_DAYS = 7
const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex')

/** Make a fresh invite for this user (old ones are cancelled). Returns the link's path. */
export async function createInvite(userId: number, username: string): Promise<string> {
  await cancelInvites(userId)
  const token = crypto.randomBytes(24).toString('base64url')
  const expires = new Date(Date.now() + INVITE_DAYS * 86_400_000)
  const { error } = await supabase.from('records').insert({
    category: 'user_invite',
    title: `Sign-in invite for @${username}`,
    status: 'open',
    due_date: expires.toISOString().slice(0, 10),
    meta: { user_id: userId, token_hash: sha256(token), expires_at: expires.toISOString() },
  })
  if (error) throw new Error('invite insert failed')
  return `/invite/${token}`
}

export async function cancelInvites(userId: number) {
  await supabase.from('records').delete().eq('category', 'user_invite').eq('meta->>user_id', String(userId))
}

export type InviteInfo = { inviteId: number; userId: number; username: string; displayName: string; expiresAt: string }

/** Look a link up. null = unknown, used, expired, or the account is switched off. */
export async function findInvite(token: string): Promise<InviteInfo | null> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null
  const { data: inv } = await supabase
    .from('records')
    .select('id, meta')
    .eq('category', 'user_invite')
    .eq('meta->>token_hash', sha256(token))
    .maybeSingle<{ id: number; meta: { user_id: number; expires_at: string } }>()
  if (!inv || new Date(inv.meta.expires_at) < new Date()) return null
  const { data: u } = await supabase
    .from('app_users')
    .select('id, username, display_name, disabled')
    .eq('id', inv.meta.user_id)
    .maybeSingle<{ id: number; username: string; display_name: string; disabled: boolean }>()
  if (!u || u.disabled) return null
  return { inviteId: inv.id, userId: u.id, username: u.username, displayName: u.display_name || u.username, expiresAt: inv.meta.expires_at }
}

/** Does this user have a link waiting to be used? (for the Admin list) */
export async function openInviteUserIds(): Promise<Set<number>> {
  const { data } = await supabase.from('records').select('meta').eq('category', 'user_invite')
  const now = new Date()
  return new Set((data ?? []).filter((r: any) => new Date(r.meta?.expires_at) > now).map((r: any) => Number(r.meta?.user_id)))
}
