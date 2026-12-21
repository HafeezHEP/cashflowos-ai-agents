import { revalidatePath } from 'next/cache'
import { supabase, supabaseConfigured } from '@/lib/supabase'
import { isEmail } from '@/lib/email'
import { sendMessage } from '@/lib/telegram'
import { ipOf, limited } from '@/lib/shop'
import { asCountry } from '@/lib/legere'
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
  const productId = Number(b.productId) || 0
  let interest: string | null = null
  if (productId) {
    const { data: prod } = await supabase.from('records').select('title').eq('id', productId).eq('category', 'lw_product').maybeSingle()
    if (prod) interest = [prod.title, clean(b.colour, 20), clean(b.size, 8)].filter(Boolean).join(' · ')
  }

  const { data: already } = await supabase.from('records').select('id,meta')
    .eq('category', 'lead').eq('meta->>list', 'legere_waitlist').eq('meta->>email', email).limit(1)
  if (already?.length) {
    const m = already[0].meta || {}
    if (interest && !(m.interests || []).includes(interest)) {
      await supabase.from('records').update({ meta: { ...m, interests: [...(m.interests || []), interest].slice(-20) } }).eq('id', already[0].id)
    }
    return Response.json({ ok: true })
  }

  const { error } = await supabase.from('records').insert({
    category: 'lead', title: name || email, status: 'new', amount: 0, notes: interest ? `Wants: ${interest}` : null,
    meta: { source: WAITLIST_SOURCE, list: 'legere_waitlist', email, phone: phone || undefined, country, lang, business: 'store', marketing_ok: true, early_bird: true, interests: interest ? [interest] : undefined },
  })
  if (error) return Response.json({ ok: false }, { status: 500 })
  const owner = process.env.OWNER_CHAT_ID?.trim()
  if (owner) {
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    await sendMessage(owner, `👟 New Légère Wear waitlist sign-up: ${esc(name || email)} (${country})${interest ? `\nWants: ${esc(interest)}` : ''}`).catch(() => undefined)
  }
  revalidatePath('/leads')
  return Response.json({ ok: true })
}
