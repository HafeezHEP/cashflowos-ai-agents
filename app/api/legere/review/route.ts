import { revalidatePath } from 'next/cache'
import { supabase, supabaseConfigured } from '@/lib/supabase'
import { escHtml } from '@/lib/email'
import { sendMessage } from '@/lib/telegram'
import { ipOf, limited } from '@/lib/shop'
import { lwProducts } from '@/lib/legere-db'
import { reviewOrder } from '@/lib/legere-reviews'
import { clean } from '@/lib/legere-http'

export const dynamic = 'force-dynamic'

// POST /api/legere/review — a buyer's review from their private link. Waits for approval.
export async function POST(req: Request) {
  if (!supabaseConfigured) return Response.json({ ok: false }, { status: 503 })
  if (limited('lwr:' + ipOf(req), 10)) return Response.json({ ok: false }, { status: 429 })
  const b = await req.json().catch(() => ({}))
  const ref = clean(b.ref, 20)
  const ctx = await reviewOrder(ref, b.k)
  if (!ctx) return Response.json({ ok: false, error: 'link' }, { status: 403 })
  const productId = Number(b.productId)
  if (!ctx.ids.includes(productId)) return Response.json({ ok: false }, { status: 400 })
  if (ctx.reviewed.includes(productId)) return Response.json({ ok: false, error: 'done' }, { status: 409 })
  const stars = Math.round(Number(b.stars))
  if (!(stars >= 1 && stars <= 5)) return Response.json({ ok: false, error: 'stars' }, { status: 400 })
  const text = String(b.text ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, 1200)
  const name = clean(b.name, 40) || String(ctx.order.meta?.customer || '').split(' ')[0] || 'Customer'
  const photos = (Array.isArray(b.photos) ? b.photos : []).map((p: unknown) => String(p)).filter((p: string) => p.startsWith(`legere-reviews/${ref}/`) && /^[\w\-/.]+$/.test(p)).slice(0, 2)
  const line = ((ctx.order.meta?.lines || []) as any[]).find(l => Number(l.id) === productId)
  const { error } = await supabase.from('records').insert({
    category: 'lw_review', title: name, status: 'pending', amount: stars,
    meta: { business: 'store', product_id: productId, order_ref: ref, text, photos, size: clean(line?.size, 8), colour: clean(line?.colour, 40), country: ctx.order.meta?.country, lang: ctx.order.meta?.lang, email: ctx.order.meta?.email },
  })
  if (error) return Response.json({ ok: false }, { status: 500 })
  const owner = process.env.OWNER_CHAT_ID?.trim()
  if (owner) {
    const p = (await lwProducts()).find(x => x.id === productId)
    await sendMessage(owner, `⭐ New Légère Wear review (${'★'.repeat(stars)}) for ${escHtml(p?.name.en || '#' + productId)} by ${escHtml(name)}${photos.length ? ` · ${photos.length} photo${photos.length > 1 ? 's' : ''}` : ''}\n${escHtml(text.slice(0, 300))}\nApprove it in the dashboard → Légère Wear → Reviews.`).catch(() => undefined)
  }
  revalidatePath('/legere-wear')
  return Response.json({ ok: true })
}
