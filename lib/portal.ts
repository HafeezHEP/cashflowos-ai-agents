import 'server-only'
import { supabase } from './supabase'
import type { Rec } from './records'

// Customer portal helpers. A portal login belongs to ONE Customers-tab record; it may
// only ever see quotes/invoices raised to that customer's company name.
export async function portalCustomer(customerId: number): Promise<{ rec: Rec; company: string } | null> {
  const { data } = await supabase.from('records').select('*').eq('id', customerId).eq('category', 'customer').maybeSingle()
  if (!data) return null
  const rec = data as Rec
  const company = String(rec.meta?.company || rec.title || '').trim()
  return company ? { rec, company } : null
}

export async function portalDocs(company: string): Promise<Rec[]> {
  const { data } = await supabase.from('records').select('*').eq('category', 'invoice').ilike('title', company.replace(/[%_\\]/g, '\\$&'))
  return ((data ?? []) as Rec[]).filter(r => r.status !== 'draft').map(r => ({ ...r, meta: r.meta ?? {} }))
}
