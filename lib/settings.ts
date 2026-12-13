import 'server-only'
import { cache } from 'react'
import { supabase, supabaseConfigured } from './supabase'
import { HIDDEN_BY_DEFAULT } from './perms'
import { BUSINESS_KEYS, DEFAULT_BUSINESS_NAMES, type BusinessKey } from './business-names'

// App-wide settings live in ONE `records` row: category 'setting', title 'app'.
//   meta.hidden_tabs     string[]                 menu modules the Admin switched off
//   meta.business_names  { digital, unit_trust, store }  display names for the switcher
export type AppSettings = { hiddenTabs: string[]; businessNames: Record<BusinessKey, string> }

export const getSettings = cache(async (): Promise<AppSettings> => {
  const fallback: AppSettings = { hiddenTabs: [...HIDDEN_BY_DEFAULT], businessNames: { ...DEFAULT_BUSINESS_NAMES } }
  if (!supabaseConfigured) return fallback
  const { data } = await supabase.from('records').select('id, meta').eq('category', 'setting').eq('title', 'app').maybeSingle()
  const meta = (data?.meta ?? {}) as Record<string, any>
  const names = { ...DEFAULT_BUSINESS_NAMES }
  for (const k of BUSINESS_KEYS) {
    const v = meta.business_names?.[k]
    if (typeof v === 'string' && v.trim()) names[k] = v.trim().slice(0, 40)
  }
  return {
    hiddenTabs: Array.isArray(meta.hidden_tabs) ? meta.hidden_tabs.filter((x: unknown) => typeof x === 'string') : fallback.hiddenTabs,
    businessNames: names,
  }
})

/** Merge a change into the settings row (creates it the first time). Server-only; callers check Admin. */
export async function saveSettings(patch: Partial<{ hidden_tabs: string[]; business_names: Record<string, string> }>) {
  const { data } = await supabase.from('records').select('id, meta').eq('category', 'setting').eq('title', 'app').maybeSingle()
  const meta = { ...((data?.meta ?? {}) as Record<string, unknown>), ...patch }
  if (data) return supabase.from('records').update({ meta }).eq('id', data.id)
  return supabase.from('records').insert({ category: 'setting', title: 'app', status: 'active', amount: 0, meta })
}
