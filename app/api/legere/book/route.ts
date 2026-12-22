import { revalidatePath } from 'next/cache'
import { supabase, supabaseConfigured } from '@/lib/supabase'
import { isEmail } from '@/lib/email'
import { sendMessage } from '@/lib/telegram'
import { ipOf, limited } from '@/lib/shop'
import { asLLang } from '@/lib/legere-text'
import { PRE_LAUNCH, bookableDates, offerOf, slotPassed, SLOTS, spaceOf, wibToday } from '@/lib/legere'
import { takenPlaces } from '@/lib/legere-db'
import { createSession, xenditReady } from '@/lib/xendit'
import { newLwRef } from '@/lib/legere-orders'
import { e164, orderCookie, siteBase } from '@/lib/legere-http'

export const dynamic = 'force-dynamic'

// POST /api/legere/book — a studio booking request (Pematangsiantar).
// Saves an 'lw_booking'. With Xendit (Indonesia) connected: status 'pending' and the
// customer goes straight to the payment page. Without it: 'requested', held until you
// confirm on WhatsApp.
// adds/updates the person in the CRM (business: Store) and pings Telegram.
const clean = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, max)

export async function POST(req: Request) {
  if (PRE_LAUNCH) return Response.json({ ok: false, error: 'not_ready' }, { status: 403 })
  if (!supabaseConfigured) return Response.json({ ok: false }, { status: 503 })
  if (limited('lwb:' + ipOf(req), 5)) return Response.json({ ok: false }, { status: 429 })
  const text = await req.text().catch(() => '')
  if (text.length > 4000) return Response.json({ ok: false }, { status: 413 })
  let b: Record<string, unknown>
  try { b = JSON.parse(text) } catch { return Response.json({ ok: false }, { status: 400 }) }
  if (b.website) return Response.json({ ok: true })

  const o = offerOf(b.offer)
  const name = clean(b.name, 100)
  const phone = clean(b.phone, 20)
  const email = clean(b.email, 200).toLowerCase()
  const note = clean(b.note, 500)
  const lang = asLLang(b.lang)
  if (!o || !name || !/^[0-9+()\-.\s]{8,20}$/.test(phone) || (email && !isEmail(email))) return Response.json({ ok: false }, { status: 400 })

  let date = '', slot = ''
  if (o.needsSlot) {
    date = clean(b.date, 10)
    slot = clean(b.slot, 5)
    if (!bookableDates().includes(date) || !(SLOTS as readonly string[]).includes(slot) || slotPassed(date, slot)) return Response.json({ ok: false }, { status: 400 })
    const taken = await takenPlaces(wibToday())
    if ((taken[`${date}|${slot}|${spaceOf(o.key)}`] || 0) >= o.capacity) return Response.json({ ok: false, full: true }, { status: 409 })
  }

  const pay = xenditReady('id')
  const ref = newLwRef('LB')
  const meta = { ref, offer: o.key, date: date || undefined, slot: slot || undefined, phone: e164(phone, 'ID'), email: email || undefined, customer: name, lang, currency: 'IDR', side: 'id', country: 'ID', business: 'store', visits: o.visits, valid_days: o.validDays }
  const { data: row, error } = await supabase.from('records').insert({
    category: 'lw_booking', title: name, status: pay ? 'pending' : 'requested', amount: o.idr,
    due_date: date || wibToday(), notes: note || null, meta,
  }).select('id').single()
  if (error || !row) return Response.json({ ok: false }, { status: 500 })
  let payUrl: string | null = null
  if (pay) {
    const base = siteBase(req)
    const s = await createSession('id', {
      ref, amount: o.idr, currency: 'IDR', country: 'ID', description: `Légère Wear studio: ${o.key}${date ? ` ${date} ${slot} WIB` : ''}`,
      locale: lang === 'id' ? 'id' : 'en', customer: { name, email: email || undefined, phone: meta.phone },
      items: [{ reference_id: o.key, type: 'PHYSICAL_SERVICE', name: `Studio ${o.key}`, net_unit_amount: o.idr, quantity: 1, category: 'Studio' }],
      successUrl: `${base}/thanks?ref=${ref}`, cancelUrl: `${base}/studio?cancelled=1`,
    })
    if (!s) {
      await supabase.from('records').update({ status: 'cancelled' }).eq('id', row.id)
      return Response.json({ ok: false }, { status: 502 })
    }
    await supabase.from('records').update({ meta: { ...meta, session_id: s.id } }).eq('id', row.id)
    payUrl = s.url
  }

  // CRM: one lead per WhatsApp number for the studio; note each booking on it.
  const { data: lead } = await supabase.from('records').select('id,meta,notes').eq('category', 'lead')
    .eq('meta->>business', 'store').eq('meta->>phone', phone).limit(1)
  const line = `Studio: ${o.key}${date ? ` ${date} ${slot}` : ''}`
  if (lead?.length) {
    await supabase.from('records').update({ notes: [lead[0].notes, line].filter(Boolean).join('\n').slice(-2000) }).eq('id', lead[0].id)
  } else {
    await supabase.from('records').insert({
      category: 'lead', title: name, status: 'new', amount: 0, notes: line,
      meta: { source: 'Légère Wear studio booking', email: email || undefined, phone, country: 'ID', lang, business: 'store' },
    })
  }

  const owner = process.env.OWNER_CHAT_ID?.trim()
  if (owner) {
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    if (!pay) await sendMessage(owner, `🧘‍♀️ Légère studio booking request: ${esc(name)} · ${o.key}${date ? ` · ${date} ${slot} WIB` : ''}\nWhatsApp ${esc(phone)}`).catch(() => undefined)
  }
  revalidatePath('/leads')
  if (payUrl) return new Response(JSON.stringify({ ok: true, url: payUrl }), { headers: { 'Content-Type': 'application/json', 'Set-Cookie': orderCookie(ref) } })
  return Response.json({ ok: true })
}
