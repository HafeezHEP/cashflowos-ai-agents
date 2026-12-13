'use server'

import { revalidatePath } from 'next/cache'
import { supabase } from '@/lib/supabase'
import { assertTab, Forbidden } from '@/lib/auth'
import { KEY_FIELDS, newSiteKey, type KeyKind } from '@/lib/websites'

// The Websites tab's special button (plain Add / Edit / Delete go through app/_actions/records.ts).

type KeyResult = { ok: true; key: string; hint: string } | { ok: false; message: string }

/**
 * "Create key" / "Replace key": makes a new API key for one website.
 *   kind 'server' → hep_live_… (secret, every event), kind 'form' → hep_form_… (public, enquiries only).
 * Only the sha256 hash and the last 4 characters are stored; the full key is returned
 * ONCE, to the person who clicked, and is never saved or logged. Replacing a key stops
 * the old one working straight away.
 */
export async function createSiteKey(id: number, kind: KeyKind = 'server'): Promise<KeyResult> {
  try {
    await assertTab('websites', 'edit')
  } catch (e) {
    if (e instanceof Forbidden) return { ok: false, message: "You don't have edit rights on Websites." }
    throw e
  }
  if (kind !== 'server' && kind !== 'form') return { ok: false, message: 'Unknown kind of key.' }
  if (!Number.isInteger(id) || id <= 0) return { ok: false, message: 'That website no longer exists.' }
  const { data: row } = await supabase.from('records').select('id, meta').eq('id', id).eq('category', 'website').maybeSingle()
  if (!row) return { ok: false, message: 'That website no longer exists.' }

  const { key, hash, hint } = newSiteKey(kind)
  const f = KEY_FIELDS[kind]
  const meta = { ...(row.meta ?? {}), [f.hash]: hash, [f.hint]: hint, [f.created]: new Date().toISOString() }
  const { error } = await supabase.from('records').update({ meta }).eq('id', id).eq('category', 'website')
  if (error) return { ok: false, message: 'Could not save the key. Try again.' }
  revalidatePath('/websites')
  return { ok: true, key, hint }
}
