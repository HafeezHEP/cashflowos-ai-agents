import { supabase, supabaseConfigured } from '@/lib/supabase'
import { isEmail } from '@/lib/email'
import { apiBase, createBill, fulfilOrder, ipOf, limited, newRef, payReady, payUrl, shopBase, toProduct, toyyibReady } from '@/lib/shop'
import { activeGateway, createPurchase } from '@/lib/chip'
import { asLang, TEXT } from '@/lib/shop-text'

export const dynamic = 'force-dynamic'

// POST /api/shop/checkout  { productId, name, email, phone, lang }
// Makes a 'pending' order, opens a CHIP purchase or ToyyibPay bill (lib/chip.ts
// activeGateway) and answers { url } to send the
// buyer to. Free products skip payment and are delivered at once. The price always
// comes from the database, never from the browser.
const bad = (status: number, error: string) => Response.json({ ok: false, error }, { status, headers: { 'Cache-Control': 'no-store' } })

export async function POST(req: Request) {
  if (!supabaseConfigured) return bad(503, 'Shop is not connected yet.')
  if (limited('checkout:' + ipOf(req), 8)) return bad(429, 'Too many tries. Please wait a minute.')
  const text = await req.text().catch(() => '')
  if (text.length > 4000) return bad(413, 'Too large.')
  let b: Record<string, unknown>
  try { b = JSON.parse(text) } catch { return bad(400, 'Bad request.') }
  const lang = asLang(b.lang)
  const t = TEXT[lang]

  const name = String(b.name ?? '').replace(/[\u0000-\u001F\u007F<>]/g, '').trim().slice(0, 100)
  const email = String(b.email ?? '').trim().toLowerCase()
  const phone = String(b.phone ?? '').trim()
  // Ticked "email me tips and new products" (PDPA: only with this consent).
  const marketingOk = b.marketing === true
  if (!name) return bad(400, t.err_name)
  if (!isEmail(email)) return bad(400, t.err_email)

  const id = Number(b.productId)
  if (!Number.isInteger(id) || id <= 0) return bad(400, 'Unknown product.')
  const { data: row } = await supabase.from('records').select('id, title, status, amount, meta').eq('id', id).eq('category', 'shop_product').maybeSingle()
  const p = row ? toProduct(row) : null
  if (!p || !p.live || !p.hasFile) return bad(404, 'This product is not available.')
  const free = p.price <= 0
  // Which gateway takes this payment. Only ToyyibPay needs a phone number; CHIP does not.
  const gateway = free ? null : await activeGateway(toyyibReady())
  if (!free) {
    if (!payReady() || !gateway) return bad(503, t.coming_soon_note)
    if (gateway === 'toyyibpay' && !/^[0-9+()\-.\s]{8,20}$/.test(phone)) return bad(400, t.err_phone)
  }

  const ref = newRef()
  const base = shopBase(req.url)
  const thanks = `${base}${lang === 'ms' ? '/ms' : ''}/thanks?o=${ref}`
  const { data: order, error } = await supabase.from('records').insert({
    category: 'shop_order', title: p.title, status: 'pending', amount: p.price,
    due_date: new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10),
    meta: { ref, product_id: p.id, product_slug: p.slug, customer: name, email, phone: phone || undefined, lang, business: 'digital', marketing_ok: marketingOk || undefined },
  }).select('id').single()
  if (error || !order) return bad(500, t.err_generic)

  let url: string
  if (free) {
    await fulfilOrder(order.id, base)
    url = thanks
  } else {
    const meta = { ref, product_id: p.id, product_slug: p.slug, customer: name, email, phone, lang, business: 'digital', marketing_ok: marketingOk || undefined }
    if (gateway === 'chip') {
      const chip = await createPurchase({
        ref, product: p.title, amount: p.price, name, email,
        returnUrl: thanks, callbackUrl: `${apiBase(base)}/api/shop/chip-callback`,
      })
      if (!chip) {
        await supabase.from('records').update({ status: 'failed' }).eq('id', order.id)
        return bad(502, t.err_generic)
      }
      await supabase.from('records').update({ meta: { ...meta, gateway: 'chip', chip_id: chip.id } }).eq('id', order.id)
      url = chip.url
    } else {
      const billCode = await createBill({ ref, product: p.title, amount: p.price, name, email, phone, base })
      if (!billCode) {
        await supabase.from('records').update({ status: 'failed' }).eq('id', order.id)
        return bad(502, t.err_generic)
      }
      await supabase.from('records').update({ meta: { ...meta, gateway: 'toyyibpay', bill_code: billCode } }).eq('id', order.id)
      url = payUrl(billCode)
    }
  }

  // This browser placed the order, so it may show the download button on the thank-you page.
  const res = Response.json({ ok: true, url }, { headers: { 'Cache-Control': 'no-store' } })
  res.headers.append('Set-Cookie', `hep_order=${ref}; Path=/; Max-Age=${60 * 60 * 24 * 7}; HttpOnly; SameSite=Lax${req.url.startsWith('https:') ? '; Secure' : ''}`)
  return res
}
