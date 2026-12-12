'use server'

import { revalidatePath } from 'next/cache'
import { supabase } from '@/lib/supabase'
import { getCurrentUser } from '@/lib/auth'
import { todayISO } from '@/lib/records'
import { isQuote } from '@/lib/invoices'
import { portalCustomer } from '@/lib/portal'

// A customer accepts one of THEIR quotes. The business then turns it into an invoice.
export async function acceptQuote(id: number): Promise<{ ok: boolean; message: string }> {
  const user = await getCurrentUser()
  if (!user || user.mustChangePassword || !user.portalCustomerId) return { ok: false, message: 'Please sign in again.' }
  const cust = await portalCustomer(user.portalCustomerId)
  if (!cust) return { ok: false, message: 'Your account is not linked to a customer. Please contact us.' }
  const { data: q } = await supabase.from('records').select('*').eq('id', id).eq('category', 'invoice').maybeSingle()
  if (!q || !isQuote(q) || String(q.title).trim().toLowerCase() !== cust.company.toLowerCase()) {
    return { ok: false, message: 'That quote was not found.' }
  }
  if (!['sent', 'draft'].includes(q.status)) return { ok: false, message: 'This quote can no longer be accepted.' }
  const today = todayISO()
  const { data: claimed } = await supabase
    .from('records')
    .update({ status: 'accepted', meta: { ...q.meta, accepted_by_customer: user.username, accepted_on: today } })
    .eq('id', id)
    .in('status', ['sent', 'draft'])
    .select('id')
  if (!claimed?.length) return { ok: false, message: 'This quote was already handled.' }
  // A to-do for the team so the invoice gets raised.
  await supabase.from('records').insert({
    category: 'task', title: `Make invoice for ${q.meta?.number} — accepted by ${cust.company} in the portal`, status: 'open',
    due_date: today, meta: { owner: 'Finance', source: 'portal', ...(q.meta?.sample ? { sample: true } : {}) },
  })
  revalidatePath('/portal')
  revalidatePath('/invoices')
  return { ok: true, message: `Thank you — ${q.meta?.number} is accepted. We will send your invoice shortly.` }
}
