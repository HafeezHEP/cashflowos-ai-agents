'use server'

import { revalidatePath } from 'next/cache'
import { supabase } from '@/lib/supabase'
import { assertTab, Forbidden } from '@/lib/auth'
import { todayISO, type Rec } from '@/lib/records'

type Result = { ok: boolean; message: string }

async function guard(tabs: string[]): Promise<Result | null> {
  try {
    for (const t of tabs) await assertTab(t, 'edit')
    return null
  } catch (e) {
    if (e instanceof Forbidden) return { ok: false, message: `You need edit rights on: ${tabs.join(', ')}.` }
    throw e
  }
}

async function loadPO(id: number): Promise<Rec | null> {
  const { data } = await supabase.from('records').select('*').eq('id', id).eq('category', 'po').maybeSingle()
  return (data as Rec) ?? null
}

const statusFor = (received: boolean, paid: boolean) => (received && paid ? 'done' : received ? 'received' : paid ? 'paid' : 'ordered')

function refresh() {
  for (const p of ['/purchase-orders', '/inventory', '/cash-out', '/']) revalidatePath(p)
}

// Goods arrived → add the quantity to the matching Inventory item's stock (once only).
export async function receivePO(id: number): Promise<Result> {
  const denied = await guard(['purchase-orders', 'inventory'])
  if (denied) return denied
  const po = await loadPO(id)
  if (!po) return { ok: false, message: 'That purchase order no longer exists.' }
  if (['draft', 'cancelled'].includes(po.status)) return { ok: false, message: 'Mark it as ordered first.' }
  if (po.meta?.received_on) return { ok: false, message: 'Already received.' }
  const name = String(po.meta?.product || '').trim().toLowerCase()
  const qty = Number(po.meta?.qty || 0)
  const { data: items } = await supabase.from('records').select('id, title, meta').eq('category', 'product')
  const item = (items ?? []).find(i => String(i.title).trim().toLowerCase() === name)
  if (!item) return { ok: false, message: `No Inventory item called "${po.meta?.product}". Fix the item name on the PO, or add it in Inventory first.` }

  const today = todayISO()
  // Claim: only one click can stamp received_on.
  const { data: claimed } = await supabase
    .from('records')
    .update({ status: statusFor(true, !!po.meta?.paid_on), meta: { ...po.meta, received_on: today, product_id: item.id } })
    .eq('id', id)
    .is('meta->>received_on', null)
    .select('id')
  if (!claimed?.length) return { ok: false, message: 'Already received.' }
  const stock = Number(item.meta?.stock || 0) + qty
  await supabase.from('records').update({ meta: { ...item.meta, stock } }).eq('id', item.id)
  refresh()
  return { ok: true, message: `Received — ${item.title} stock is now ${stock}.` }
}

// Supplier paid → post it to Cash Out (once only).
export async function payPO(id: number): Promise<Result> {
  const denied = await guard(['purchase-orders', 'cash-out'])
  if (denied) return denied
  const po = await loadPO(id)
  if (!po) return { ok: false, message: 'That purchase order no longer exists.' }
  if (['draft', 'cancelled'].includes(po.status)) return { ok: false, message: 'Mark it as ordered first.' }
  if (po.meta?.paid_on) return { ok: false, message: 'Already paid.' }
  const today = todayISO()
  const { data: claimed } = await supabase
    .from('records')
    .update({ status: statusFor(!!po.meta?.received_on, true), meta: { ...po.meta, paid_on: today } })
    .eq('id', id)
    .is('meta->>paid_on', null)
    .select('id')
  if (!claimed?.length) return { ok: false, message: 'Already paid.' }
  const { data: cash, error } = await supabase
    .from('records')
    .insert({
      category: 'cash_out',
      title: `${po.meta?.number ?? 'PO'} · ${po.title}`,
      amount: po.amount,
      status: 'paid',
      due_date: today,
      meta: { category: 'Supplies', po_number: po.meta?.number, po_id: po.id, ...(po.meta?.sample ? { sample: true } : {}) },
    })
    .select('id')
  if (error) {
    await supabase.from('records').update({ status: po.status, meta: po.meta }).eq('id', id)
    return { ok: false, message: 'Could not add it to Cash Out. Try again.' }
  }
  await supabase.from('records').update({ meta: { ...po.meta, paid_on: today, cash_out_id: cash?.[0]?.id } }).eq('id', id)
  refresh()
  return { ok: true, message: 'Paid and added to Cash Out.' }
}
