import { revalidatePath } from 'next/cache'
import { supabaseConfigured } from '@/lib/supabase'
import { isRef, settleOrder, shopBase } from '@/lib/shop'

export const dynamic = 'force-dynamic'

// POST /api/shop/chip-callback — CHIP's success_callback (JSON Purchase, with our
// order ref in `reference`). The message itself proves nothing, so it is only a
// nudge: settleOrder() asks CHIP's own API whether the purchase was really paid,
// for our ref and the right amount, before anything is delivered. Safe to receive
// many times (CHIP retries until it gets a 200).
export async function POST(req: Request) {
  if (!supabaseConfigured) return new Response('not ready', { status: 503 })
  const text = await req.text().catch(() => '')
  if (text.length > 200_000) return new Response('OK')
  let ref = ''
  try { ref = String((JSON.parse(text) as { reference?: unknown })?.reference ?? '') } catch { /* not JSON */ }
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
