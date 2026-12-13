'use server'

import { revalidatePath } from 'next/cache'
import { supabase } from '@/lib/supabase'
import { assertTab, Forbidden } from '@/lib/auth'
import { adsGroupOf, saveWeeklyNumbers, type WeekEntry } from '@/lib/social'

// Social Accounts actions. Both need EDIT rights on the 'social' tab (checked here,
// on the server, every time). Adding / editing / deleting an account itself goes
// through the generic editor (app/_actions/records.ts, form in lib/forms/social.ts).

type Result = { ok: boolean; message: string }

async function guard(): Promise<Result | null> {
  try {
    await assertTab('social', 'edit')
    return null
  } catch (e) {
    if (e instanceof Forbidden) return { ok: false, message: 'You need edit rights on Social Accounts for that.' }
    throw e
  }
}

/** Blank → null; anything else must be a whole number of 0 or more. */
function count(v: unknown): number | null | 'bad' {
  const s = String(v ?? '').replace(/[,\s]/g, '')
  if (!s) return null
  const n = Number(s)
  return Number.isFinite(n) && n >= 0 && n <= 2_000_000_000 ? Math.round(n) : 'bad'
}

/**
 * "This week's numbers": one row per account. Rows without a followers number are
 * skipped. Writes through lib/social.ts saveWeeklyNumbers (the same path the bot uses).
 */
export async function saveWeekNumbers(
  rows: { id: number; followers: string; posts: string; reach: string; engagement: string }[],
): Promise<Result> {
  const denied = await guard()
  if (denied) return denied
  if (!Array.isArray(rows) || rows.length > 100) return { ok: false, message: 'Nothing to save.' }

  const entries: WeekEntry[] = []
  for (const r of rows) {
    const id = Number(r?.id)
    const followers = count(r?.followers)
    if (!Number.isInteger(id) || followers === null) continue
    const posts = count(r.posts), reach = count(r.reach), engagement = count(r.engagement)
    if ([followers, posts, reach, engagement].includes('bad')) {
      return { ok: false, message: 'Please type plain numbers (0 or more), e.g. 1250.' }
    }
    entries.push({ id, followers: followers as number, posts: posts as number | null, reach: reach as number | null, engagement: engagement as number | null })
  }
  if (!entries.length) return { ok: false, message: 'Type at least one followers number first.' }

  const res = await saveWeeklyNumbers(entries)
  revalidatePath('/social')
  if (!res.ok) return { ok: false, message: res.problems.join(' ') || 'Could not save — try again.' }
  return {
    ok: true,
    message: `Saved ${res.saved.length} account${res.saved.length === 1 ? '' : 's'} for this week.` +
      (res.problems.length ? ` Note: ${res.problems.join(' ')}` : ''),
  }
}

/** Tick / untick one "Ads readiness" step on an account (stored in meta.ads_steps). */
export async function toggleAdsStep(id: number, step: string): Promise<Result> {
  const denied = await guard()
  if (denied) return denied
  if (!Number.isInteger(id) || id <= 0) return { ok: false, message: 'Account not found.' }

  const { data: acc } = await supabase.from('records').select('id, meta').eq('id', id).eq('category', 'social')
    .maybeSingle<{ id: number; meta: Record<string, any> | null }>()
  if (!acc) return { ok: false, message: 'Account not found.' }
  const meta = acc.meta ?? {}
  const group = adsGroupOf(meta.platform)
  if (!group || !group.steps.some(s => s.key === step)) return { ok: false, message: 'That step does not apply to this platform.' }

  const now: string[] = Array.isArray(meta.ads_steps) ? meta.ads_steps.filter((x: unknown) => typeof x === 'string') : []
  const next = now.includes(step) ? now.filter(s => s !== step) : [...now, step]
  const { error } = await supabase.from('records').update({ meta: { ...meta, ads_steps: next } }).eq('id', id).eq('category', 'social')
  if (error) return { ok: false, message: 'Could not save — try again.' }
  revalidatePath('/social')
  return { ok: true, message: 'Saved.' }
}
