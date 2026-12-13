'use server'

import { revalidatePath } from 'next/cache'
import { supabase } from '@/lib/supabase'
import { assertTab, Forbidden } from '@/lib/auth'
import { LEAD_STAGES, type Rec } from '@/lib/records'
import { stageOf } from '@/lib/crm'
import { todayMYT } from '@/lib/brief'

// The CRM's special buttons (the plain Add / Edit / Delete go through app/_actions/records.ts).
// Every action re-checks the user's rights on the server.

type Result = { ok: boolean; message: string; id?: number }

async function allowed(tab: string): Promise<boolean> {
  try {
    await assertTab(tab, 'edit')
    return true
  } catch (e) {
    if (e instanceof Forbidden) return false
    throw e
  }
}

async function loadLead(id: number): Promise<Rec | null> {
  if (!Number.isInteger(id) || id <= 0) return null
  const { data } = await supabase.from('records').select('*').eq('id', id).eq('category', 'lead').maybeSingle()
  return data ? ({ ...data, meta: data.meta ?? {} } as Rec) : null
}

function refresh() {
  revalidatePath('/leads')
  revalidatePath('/customers')
  revalidatePath('/')
  revalidatePath('/world')
}

/** ← / → on a Pipeline card: move the lead one stage back or forward. */
export async function moveLeadStage(id: number, dir: -1 | 1): Promise<Result> {
  if (!(await allowed('leads'))) return { ok: false, message: "You don't have edit rights on the Pipeline." }
  const lead = await loadLead(id)
  if (!lead) return { ok: false, message: 'That lead no longer exists.' }
  const from = stageOf(lead)
  const i = LEAD_STAGES.indexOf(from) + (dir === 1 ? 1 : -1)
  if (i < 0 || i >= LEAD_STAGES.length) return { ok: false, message: 'It is already at the end of the pipeline.' }
  const to = LEAD_STAGES[i]
  // Remember the day a lead was won, for the "Won this month" tile.
  const meta = { ...lead.meta }
  if (to === 'closed') meta.closed_at = todayMYT()
  const { error } = await supabase.from('records').update({ status: to, meta }).eq('id', id).eq('category', 'lead')
  if (error) return { ok: false, message: 'Could not move it. Try again.' }
  refresh()
  return { ok: true, message: `Moved to ${to}.` }
}

/** "Make customer" on a won lead: create the customer record and link the two together. */
export async function makeCustomerFromLead(id: number): Promise<Result> {
  if (!(await allowed('customers'))) return { ok: false, message: "You don't have edit rights on Customers." }
  if (!(await allowed('leads'))) return { ok: false, message: "You don't have edit rights on the Pipeline." }
  const lead = await loadLead(id)
  if (!lead) return { ok: false, message: 'That lead no longer exists.' }
  if (stageOf(lead) !== 'closed') return { ok: false, message: 'Only a closed (won) lead can become a customer.' }
  if (lead.meta?.customer_id) {
    const { data: linked } = await supabase.from('records').select('id').eq('id', Number(lead.meta.customer_id)).eq('category', 'customer').maybeSingle()
    if (linked) return { ok: true, message: 'Already a customer.', id: Number(lead.meta.customer_id) }
    // The linked customer was deleted: fall through and make a fresh one.
  }

  // Reuse, never duplicate: a customer made from this lead before (a double click), or one
  // with the same email (a returning customer who came back in as a new lead).
  const { data: existing } = await supabase
    .from('records').select('id').eq('category', 'customer').eq('meta->>lead_id', String(id)).limit(1)
  let customerId = existing?.[0]?.id as number | undefined
  const email = String(lead.meta?.email ?? '').trim().toLowerCase()
  if (!customerId && email) {
    const { data: sameEmail } = await supabase
      .from('records').select('id').eq('category', 'customer').ilike('meta->>email', email).limit(1)
    customerId = sameEmail?.[0]?.id as number | undefined
  }

  if (!customerId) {
    const meta: Record<string, unknown> = { lead_id: lead.id, since: todayMYT() }
    for (const k of ['business', 'email', 'phone'] as const) if (lead.meta?.[k]) meta[k] = lead.meta[k]
    if (lead.meta?.sample) meta.sample = true // practice data stays practice data
    const { data, error } = await supabase
      .from('records')
      .insert({ category: 'customer', title: lead.title, status: 'active', amount: 0, notes: lead.notes, meta })
      .select('id')
      .single()
    if (error || !data) return { ok: false, message: 'Could not create the customer. Try again.' }
    customerId = data.id as number
    // Two clicks at once: the slower one sees a second copy with the same lead_id and removes its own.
    const { data: twins } = await supabase
      .from('records').select('id').eq('category', 'customer').eq('meta->>lead_id', String(id)).order('id', { ascending: true })
    if (twins && twins.length > 1 && twins[0].id !== customerId) {
      await supabase.from('records').delete().eq('id', customerId).eq('category', 'customer')
      customerId = twins[0].id as number
    }
  }

  await supabase.from('records').update({ meta: { ...lead.meta, customer_id: customerId } }).eq('id', id)
  refresh()
  return { ok: true, message: `${lead.title} is now a customer.`, id: customerId }
}
