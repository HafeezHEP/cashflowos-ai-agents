import { revalidatePath } from 'next/cache'
import { supabaseConfigured } from '@/lib/supabase'
import { isRef, settleOrder, shopBase } from '@/lib/shop'

export const dynamic = 'force-dynamic'

// POST /api/shop/callback — ToyyibPay tells us a bill changed (form fields:
// refno, status, reason, billcode, order_id, amount, transaction_time).
// The message itself proves nothing, so we only use it as a nudge: settleOrder()
// asks ToyyibPay's own API whether our order was really paid, for the right amount,
// before anything is delivered. Safe to receive many times.
export async function POST(req: Request) {
  if (!supabaseConfigured) return new Response('not ready', { status: 503 })
  const form = await req.formData().catch(() => null)
  const ref = String(form?.get('order_id') ?? '')
  if (!isRef(ref)) return new Response('OK')
  const st = await settleOrder(ref, process.env.SHOP_URL?.trim() || shopBase())
  if (st === 'paid') {
    revalidatePath('/online-shop')
    revalidatePath('/cash-in')
    revalidatePath('/websites')
    revalidatePath('/')
  }
  return new Response('OK')
}
