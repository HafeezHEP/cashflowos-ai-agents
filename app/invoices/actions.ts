'use server'

import { revalidatePath } from 'next/cache'
import { supabase } from '@/lib/supabase'
import { assertTab, Forbidden } from '@/lib/auth'
import { todayISO, type Rec } from '@/lib/records'
import { isQuote, nextNumber } from '@/lib/invoices'

type Result = { ok: boolean; message: string }

async function load(id: number): Promise<Rec | null> {
  const { data } = await supabase.from('records').select('*').eq('id', id).eq('category', 'invoice').maybeSingle()
  return (data as Rec) ?? null
}

function refresh() {
  revalidatePath('/invoices')
  revalidatePath('/cash-in')
  revalidatePath('/')
}

// Quote accepted → make the matching invoice (due in 14 days) and mark the quote accepted.
export async function quoteToInvoice(id: number): Promise<Result> {
  try {
    await assertTab('invoices', 'edit')
  } catch (e) {
    if (e instanceof Forbidden) return { ok: false, message: "You don't have edit rights on Invoices & Quotes." }
    throw e
  }
  const q = await load(id)
  if (!q || !isQuote(q)) return { ok: false, message: 'That quote no longer exists.' }
  if (q.meta?.invoice_number) return { ok: false, message: `Already turned into ${q.meta.invoice_number}.` }

  const { data: all } = await supabase.from('records').select('meta').eq('category', 'invoice')
  const today = todayISO()
  const number = nextNumber((all ?? []) as Rec[], 'INV', today.slice(0, 4))
  const due = new Date(Date.parse(today) + 14 * 86_400_000).toISOString().slice(0, 10)

  // Claim the quote first so two clicks can't make two invoices.
  const { data: claimed } = await supabase
    .from('records')
    .update({ status: 'accepted', meta: { ...q.meta, invoice_number: number } })
    .eq('id', id)
    .is('meta->>invoice_number', null)
    .select('id')
  if (!claimed?.length) return { ok: false, message: 'This quote already has an invoice.' }

  const { error } = await supabase.from('records').insert({
    category: 'invoice',
    title: q.title,
    amount: q.amount,
    status: 'sent',
    due_date: due,
    notes: q.notes,
    meta: {
      number, doc_type: 'Invoice', items: q.meta?.items, from_quote: q.meta?.number,
      ...(q.meta?.sample ? { sample: true } : {}),
    },
  })
  if (error) return { ok: false, message: 'Could not create the invoice. Try again.' }
  refresh()
  return { ok: true, message: `Created ${number} from ${q.meta?.number ?? 'the quote'}.` }
}

// Invoice paid → mark it paid and add the money to Cash In (once only).
export async function recordPayment(id: number): Promise<Result> {
  try {
    await assertTab('invoices', 'edit')
    await assertTab('cash-in', 'edit')
  } catch (e) {
    if (e instanceof Forbidden) return { ok: false, message: 'You need edit rights on both Invoices and Cash In.' }
    throw e
  }
  const inv = await load(id)
  if (!inv || isQuote(inv)) return { ok: false, message: 'That invoice no longer exists.' }
  const today = todayISO()

  // Flip to paid only if it isn't already — this is the once-only guard.
  const { data: claimed } = await supabase
    .from('records')
    .update({ status: 'paid', meta: { ...inv.meta, paid_on: today } })
    .eq('id', id)
    .not('status', 'in', '("paid","cancelled")')
    .select('id')
  if (!claimed?.length) return { ok: false, message: 'This invoice is already paid or cancelled.' }

  const { data: cash, error } = await supabase
    .from('records')
    .insert({
      category: 'cash_in',
      title: `${inv.meta?.number ?? 'Invoice'} · ${inv.title}`,
      amount: inv.amount,
      status: 'paid',
      due_date: today,
      meta: {
        customer: inv.title, invoice_number: inv.meta?.number, invoice_id: inv.id,
        ...(inv.meta?.sample ? { sample: true } : {}),
      },
    })
    .select('id')
  if (error) {
    // Put the invoice back so the payment can be recorded again.
    await supabase.from('records').update({ status: inv.status, meta: inv.meta }).eq('id', id)
    return { ok: false, message: 'Could not add it to Cash In. Try again.' }
  }
  await supabase.from('records').update({ meta: { ...inv.meta, paid_on: today, cash_in_id: cash?.[0]?.id } }).eq('id', id)
  refresh()
  return { ok: true, message: `Marked paid and added to Cash In.` }
}
