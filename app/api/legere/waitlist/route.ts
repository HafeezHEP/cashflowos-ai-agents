import { revalidatePath } from 'next/cache'
import { supabase, supabaseConfigured } from '@/lib/supabase'
import { isEmail } from '@/lib/email'
import { sendMessage } from '@/lib/telegram'
import { ipOf, limited } from '@/lib/shop'
import { asCountry, COLOURS, SELLER } from '@/lib/legere'
import type { RestockWish } from '@/lib/legere-restock'
import { newLwCode, sendLwWelcome } from '@/lib/legere-codes'
import { asFrom } from '@/lib/legere-visits'
import { asLLang, COUNTRIES } from '@/lib/legere-text'

export const dynamic = 'force-dynamic'

// POST /api/legere/waitlist — Légère Wear's "coming soon" waitlist → a lead in the
// Pipeline (business: Store) + a Telegram ping. Signing up twice is fine (no duplicate).
const clean = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, max)
const WAITLIST_SOURCE = 'Légère Wear waitlist'

export async function POST(req: Request) {
  if (!supabaseConfigured) return Response.json({ ok: false }, { status: 503 })
  if (limited('lw:' + ipOf(req), 5)) return Response.json({ ok: false }, { status: 429 })
  const text = await req.text().catch(() => '')
  if (text.length > 4000) return Response.json({ ok: false }, { status: 413 })
  let b: Record<string, unknown>
  try { b = JSON.parse(text) } catch { return Response.json({ ok: false }, { status: 400 }) }
  if (b.website) return Response.json({ ok: true }) // the hidden bot trap was filled in
  const name = clean(b.name, 100)
  const email = clean(b.email, 200).toLowerCase()
  const phone = clean(b.phone, 20)
  // The form's countries, or the shop's (product pages also send AE, SA and INTL).
  const country = asCountry(b.country) ?? COUNTRIES.find(c => c === b.country) ?? 'OTHER'
  const lang = asLLang(b.lang)
  if (!isEmail(email) || b.consent !== true) return Response.json({ ok: false }, { status: 400 })
  if (phone && !/^[0-9+()\-.\s]{6,20}$/.test(phone)) return Response.json({ ok: false }, { status: 400 })

  // "Notify me" on a product page also sends which piece, colour and size they want.
  // The wishlist page sends several pieces at once (productIds); "back in stock" adds restock.
  const productId = Number(b.productId) || 0
  const many = Array.isArray(b.productIds) ? (b.productIds as unknown[]).map(Number).filter(n => Number.isInteger(n) && n > 0).slice(0, 20) : []
  const wanted: string[] = []
  let restock: RestockWish | null = null
  if (productId) {
    const { data: prod } = await supabase.from('records').select('title').eq('id', productId).eq('category', 'lw_product').maybeSingle()
    if (prod) wanted.push([prod.title, clean(b.colour, 20), clean(b.size, 8), b.restock === true ? 'back in stock' : ''].filter(Boolean).join(' · '))
    // Sold out in their size: remember exactly what to watch, so the back-in-stock email goes out by itself.
    if (prod && b.restock === true) {
      const colour = clean(b.colour, 20)
      const c = asCountry(b.country)
      restock = { id: productId, colour: COLOURS[colour] ? colour : '', size: clean(b.size, 8), side: c ? SELLER[c] : 'my', lang, at: new Date().toISOString() }
    }
  } else if (many.length) {
    const { data: prods } = await supabase.from('records').select('title').in('id', many).eq('category', 'lw_product')
    for (const x of prods || []) wanted.push(`${x.title} · wishlist`)
  }
  const interest: string | null = wanted.length ? wanted.join(' | ') : null

  const { data: already } = await supabase.from('records').select('id,meta')
    .eq('category', 'lead').eq('meta->>list', 'legere_waitlist').eq('meta->>email', email).limit(1)
  if (already?.length) {
    const m = already[0].meta || {}
    const fresh = wanted.filter(w => !(m.interests || []).includes(w))
    const list: RestockWish[] = Array.isArray(m.restock) ? m.restock : []
    const r = restock
    const newRestock = r && !list.some(x => x.id === r.id && x.colour === r.colour && x.size === r.size && x.side === r.side)
    if (fresh.length || newRestock || !m.code) {
      await supabase.from('records').update({ meta: { ...m, code: m.code || await newLwCode(), interests: [...(m.interests || []), ...fresh].slice(-30), restock: newRestock && r ? [...list, r].slice(-20) : m.restock } }).eq('id', already[0].id)
    }
    return Response.json({ ok: true })
  }

  const { error } = await supabase.from('records').insert({
    category: 'lead', title: name || email, status: 'new', amount: 0, notes: interest ? `Wants: ${interest}` : null,
    meta: { source: WAITLIST_SOURCE, list: 'legere_waitlist', email, phone: phone || undefined, country, lang, from: asFrom(b.from) ?? undefined, business: 'store', marketing_ok: true, early_bird: true, code: await newLwCode(), interests: wanted.length ? wanted : undefined, restock: restock ? [restock] : undefined },
  })
  if (error) return Response.json({ ok: false }, { status: 500 })
  const welcomed = await sendLwWelcome(email, lang) // still on the list even if this email fails
  const owner = process.env.OWNER_CHAT_ID?.trim()
  if (owner) {
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    await sendMessage(owner, `👟 New Légère Wear waitlist sign-up: ${esc(name || email)} (${country})${interest ? `\nWants: ${esc(interest)}` : ''}${welcomed ? '' : '\n⚠️ The welcome email did not send.'}`).catch(() => undefined)
  }
  revalidatePath('/leads')
  return Response.json({ ok: true })
}
