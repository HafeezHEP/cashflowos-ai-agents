import 'server-only'
import { supabase, supabaseConfigured } from '@/lib/supabase'
import { readUtSettings, UT_DEFAULTS, type UtSettings } from '@/lib/unit-trust'

// The Unit Trust settings row (category 'setting', title 'unit_trust'):
//   meta.default_sales_charge, meta.default_share (last rates used, prefill the sale form)
//   meta.cpd_target (yearly CPD points goal, Admin edits it)
// getRecords() hides 'setting' rows, so this reads the row directly.
export async function getUtSettings(): Promise<UtSettings> {
  if (!supabaseConfigured) return { ...UT_DEFAULTS }
  const { data } = await supabase.from('records').select('meta').eq('category', 'setting').eq('title', 'unit_trust').maybeSingle()
  return readUtSettings((data?.meta ?? {}) as Record<string, unknown>)
}
