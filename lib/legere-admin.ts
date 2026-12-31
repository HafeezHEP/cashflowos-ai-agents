import 'server-only'
import { supabase } from './supabase'
import { lwProducts } from './legere-db'

// What the dashboard's "Légère Wear" page reads: orders, studio bookings and the waitlist.

export type LwOrderRow = { id: number; title: string; status: string; amount: number; created: string; meta: Record<string, any> }
const cols = 'id,title,status,amount,created_at,meta,notes,due_date'
const row = (r: any): LwOrderRow & { notes: string | null; due: string | null } =>
  ({ id: r.id, title: r.title, status: r.status, amount: Number(r.amount) || 0, created: r.created_at, meta: r.meta || {}, notes: r.notes, due: r.due_date })

export async function lwOrders(limit = 200) {
  const { data } = await supabase.from('records').select(cols).eq('category', 'lw_order').order('created_at', { ascending: false }).limit(limit)
  return (data || []).map(row)
}
export async function lwBookings(limit = 300) {
  const { data } = await supabase.from('records').select(cols).eq('category', 'lw_booking').order('created_at', { ascending: false }).limit(limit)
  return (data || []).map(row)
}
export async function lwWaitlist(limit = 500) {
  const { data } = await supabase.from('records').select('id,title,status,notes,created_at,meta')
    .eq('category', 'lead').eq('meta->>list', 'legere_waitlist').order('created_at', { ascending: false }).limit(limit)
  return (data || []).map((r: any) => ({ id: r.id, name: r.title as string, status: r.status as string, created: r.created_at as string, meta: (r.meta || {}) as Record<string, any> }))
}
/** Daily visit counts, newest first (meta: visitors, from). */
export async function lwVisits(limit = 30) {
  const { data } = await supabase.from('records').select(cols).eq('category', 'traffic').eq('meta->>list', 'legere_visits').order('due_date', { ascending: false }).limit(limit)
  return (data || []).map(row)
}
export { lwProducts }
