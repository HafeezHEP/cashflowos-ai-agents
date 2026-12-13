'use server'

import { cookies } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { requireUser, assertAdmin, Forbidden } from '@/lib/auth'
import { BIZ_COOKIE, BUSINESS_KEYS, isBusinessKey } from '@/lib/business-names'
import { saveSettings } from '@/lib/settings'
import { TAB_DEFS } from '@/lib/perms'

/** The top switcher: remember which business this browser is looking at. */
export async function setBusiness(view: string) {
  await requireUser()
  const jar = await cookies()
  if (isBusinessKey(view)) jar.set(BIZ_COOKIE, view, { path: '/', sameSite: 'lax', httpOnly: true, secure: process.env.NODE_ENV === 'production', maxAge: 60 * 60 * 24 * 365 })
  else jar.delete(BIZ_COOKIE)
  revalidatePath('/', 'layout')
}

type Result = { ok: boolean; message: string }

/** Admin → Businesses: rename the three businesses. */
export async function renameBusinesses(names: Record<string, string>): Promise<Result> {
  try { await assertAdmin() } catch (e) { if (e instanceof Forbidden) return { ok: false, message: 'Admins only.' }; throw e }
  const clean: Record<string, string> = {}
  for (const k of BUSINESS_KEYS) {
    const v = String(names?.[k] ?? '').trim().slice(0, 40)
    if (!v) return { ok: false, message: 'Every business needs a name.' }
    clean[k] = v
  }
  const { error } = await saveSettings({ business_names: clean })
  if (error) return { ok: false, message: 'Could not save. Try again.' }
  revalidatePath('/', 'layout')
  return { ok: true, message: 'Saved.' }
}

/** Admin → Modules: show or hide menu tabs (nothing is deleted). */
export async function setHiddenTabs(hidden: string[]): Promise<Result> {
  try { await assertAdmin() } catch (e) { if (e instanceof Forbidden) return { ok: false, message: 'Admins only.' }; throw e }
  const keys = new Set(TAB_DEFS.map(t => t.key))
  const clean = [...new Set((Array.isArray(hidden) ? hidden : []).filter(k => keys.has(k) && k !== 'dashboard'))]
  const { error } = await saveSettings({ hidden_tabs: clean })
  if (error) return { ok: false, message: 'Could not save. Try again.' }
  revalidatePath('/', 'layout')
  return { ok: true, message: 'Saved.' }
}
