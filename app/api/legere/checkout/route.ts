import { supabase, supabaseConfigured } from '@/lib/supabase'
import { isEmail } from '@/lib/email'
import { ipOf, limited } from '@/lib/shop'
import { lwProducts } from '@/lib/legere-db'
import { MY_EAST_STATES, MY_STATES, PRE_LAUNCH, myrFromIdr, needsState, quoteCart, type CartLine } from '@/lib/legere'
import { asLLang } from '@/lib/legere-text'
import { lwRates } from '@/lib/legere-rates'
import { createSession, payAccount, xenditReady, type SessionItem } from '@/lib/xendit'
import { newLwRef } from '@/lib/legere-orders'
import { clean, cookieOf, countryOf, e164, orderCookie, siteBase } from '@/lib/legere-http'
import { checkLwCode } from '@/lib/legere-codes'
import { ACCT_COOKIE, emailFromSession, updateAccount } from '@/lib/legere-account'

export const dynamic = 'force-dynamic'

// POST /api/legere/checkout — bag + contact + address → a pending 'lw_order' and a Xendit
// payment page on the right side's account (Indonesia: Rupiah; Malaysia/Singapore: RM).
// While Indonesia has no account of its own, its orders stay in Rupiah but the card is charged
// the same amount in RM on the Malaysian account (which cannot charge Rupiah): meta.charge.
export async function POST(req: Request) {
  if (PRE_LAUNCH) return Response.json({ ok: false, error: 'not_ready' }, { status: 403 })
  if (!supabaseConfigured) return Response.json({ ok: false }, { status: 503 })
  if (limited('lwc:' + ipOf(req), 6)) return Response.json({ ok: false }, { status: 429 })
  const text = await req.text().catch(() => '')
  if (text.length > 8000) return Response.json({ ok: false }, { status: 413 })
  let b: Record<string, any>
  try { b = JSON.parse(text) } catch { return Response.json({ ok: false }, { status: 400 }) }

  const country = countryOf(req)
  const lang = asLLang(b.lang)
  const name = clean(b.name, 100)
  const email = clean(b.email, 200).toLowerCase()
  const phoneRaw = clean(b.phone, 20)
  const a = b.address || {}
  const address = { line1: clean(a.line1, 160), line2: clean(a.line2, 160), city: clean(a.city, 80), state: clean(a.state, 80), postcode: clean(a.postcode, 12), country }
  if (!name || !isEmail(email) || !/^[0-9+()\-.\s]{8,20}$/.test(phoneRaw)) return Response.json({ ok: false, error: 'contact' }, { status: 400 })
  if (!address.line1 || !address.city || !address.postcode || (needsState(country) && !address.state)) return Response.json({ ok: false, error: 'address' }, { status: 400 })
  if (country === 'MY' && !MY_STATES.includes(address.state)) return Response.json({ ok: false, error: 'address' }, { status: 400 })

  const cart: CartLine[] = Array.isArray(b.cart) ? b.cart.slice(0, 20) : []
  const codeRaw = clean(b.code, 20).toUpperCase()
  const code = codeRaw ? await checkLwCode(codeRaw, email) : null
  if (code && !code.ok) return Response.json({ ok: false, error: 'code', why: code.why }, { status: 400 })
  const q = quoteCart(cart, await lwProducts(), country, MY_EAST_STATES.includes(address.state), false, { code: !!code?.ok })
  if (!q.lines.length || q.problems.length) return Response.json({ ok: false, error: 'cart', problems: q.problems }, { status: 409 })
  const account = payAccount(q.side)
  if (!xenditReady(account)) return Response.json({ ok: false, error: 'not_ready' }, { status: 503 })

  const ref = newLwRef('LW')
  const phone = e164(phoneRaw, country)
  const charge = account === q.side ? undefined : { side: account, currency: 'MYR' as const, amount: myrFromIdr(q.total, await lwRates()) }
  const meta = {
    ref, side: q.side, currency: q.currency, country, lang, business: 'store', customer: name, email, phone, address,
    lines: q.lines, subtotal: q.subtotal, shipping: q.shipping, free_tote: q.freeTote || undefined,
    discount: q.discount || undefined, discount_kind: q.discountKind, code: q.discountKind === 'code' ? codeRaw : undefined, charge,
  }
  const { data: order, error } = await supabase.from('records').insert({
    category: 'lw_order', title: name, status: 'pending', amount: q.total,
    due_date: new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10), meta,
  }).select('id').single()
  if (error || !order) return Response.json({ ok: false }, { status: 500 })

  const base = siteBase(req)
  const items: SessionItem[] = q.lines.map(l => ({ reference_id: `${l.slug}-${l.colour}-${l.size}`.slice(0, 64), type: 'PHYSICAL_PRODUCT' as const, name: `${l.name}${l.size ? ' ' + l.size : ''}`.slice(0, 100), net_unit_amount: l.unit, quantity: l.qty, category: 'Activewear' }))
  if (q.shipping > 0) items.push({ reference_id: 'shipping', type: 'FEE' as const, name: 'Shipping', net_unit_amount: q.shipping, quantity: 1, category: 'Shipping' })
  const s = await createSession(account, {
    ref, amount: charge?.amount ?? q.total, currency: charge?.currency ?? q.currency, country: account === 'id' ? 'ID' : 'MY',
    description: `Légère Wear order ${ref}`, locale: lang === 'id' ? 'id' : 'en',
    // With a discount, or Rupiah prices charged in RM, the item prices don't add up to the total: show the total only.
    customer: { name, email, phone }, items: q.discount || charge ? undefined : items, channels: charge ? ['CARDS'] : undefined,
    successUrl: `${base}/thanks?ref=${ref}`, cancelUrl: `${base}/cart?cancelled=1`,
  })
  if (!s) {
    await supabase.from('records').update({ status: 'cancelled' }).eq('id', order.id)
    return Response.json({ ok: false, error: 'gateway' }, { status: 502 })
  }
  await supabase.from('records').update({ meta: { ...meta, session_id: s.id } }).eq('id', order.id)
  // Logged in: remember these details for next time.
  const acct = emailFromSession(cookieOf(req, ACCT_COOKIE))
  if (acct && acct === email) await updateAccount(acct, { name, phone: phoneRaw, address }).catch(() => undefined)
  return new Response(JSON.stringify({ ok: true, url: s.url }), { headers: { 'Content-Type': 'application/json', 'Set-Cookie': orderCookie(ref) } })
}
