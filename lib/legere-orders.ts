import 'server-only'
import { randomBytes } from 'crypto'
import { supabase } from './supabase'
import { sendMessage } from './telegram'
import { escHtml, isEmail, sendEmail } from './email'
import { sessionStatus, type Side } from './xendit'
import { lwRates } from './legere-rates'
import { COLOURS, myrFromIdr, fmtIDR, fmtMYR, offerOf, lineParts } from './legere'
import { LTEXT, asLLang } from './legere-text'
import { markLwCodeUsed } from './legere-codes'

// Légère Wear: what happens when a payment comes in (shop orders 'LW…' and studio bookings 'LB…').

const REF_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const newLwRef = (prefix: 'LW' | 'LB') => prefix + Array.from(randomBytes(10), b => REF_CHARS[b % REF_CHARS.length]).join('')

type Row = { id: number; category: string; title: string; status: string; amount: number; notes: string | null; meta: Record<string, any> }
export async function payableByRef(ref: string): Promise<Row | null> {
  const { data } = await supabase.from('records').select('id,category,title,status,amount,notes,meta')
    .in('category', ['lw_order', 'lw_booking']).eq('meta->>ref', ref).limit(1)
  return (data?.[0] as Row) || null
}

const money = (n: number, cur: string) => (cur === 'IDR' ? fmtIDR(n) : fmtMYR(n))

/** Look at Xendit and bring the order up to date. Returns its status afterwards. */
export async function settleLw(ref: string): Promise<string | null> {
  const r = await payableByRef(ref)
  if (!r) return null
  if (r.status !== 'pending' || !r.meta.session_id) return r.status
  const s = await sessionStatus((r.meta.charge?.side ?? r.meta.side) as Side, r.meta.session_id)
  if (s.status === 'COMPLETED') {
    const due = Number(r.meta.charge?.amount ?? r.amount)
    if (s.amount !== undefined && Math.abs(s.amount - due) > 0.01) {
      console.error('[LEGERE] amount mismatch on', ref, s.amount, due)
      return r.status
    }
    await fulfilLw(r)
    return (await payableByRef(ref))?.status ?? 'paid'
  }
  if (s.status === 'EXPIRED' || s.status === 'CANCELED') {
    await supabase.from('records').update({ status: 'expired' }).eq('id', r.id).eq('status', 'pending')
    return 'expired'
  }
  return r.status
}

export async function fulfilLw(r: Row) {
  // Claim it: only the first caller (webhook, thanks page…) moves pending → paid.
  const nextStatus = 'paid'
  const { data: won } = await supabase.from('records').update({ status: nextStatus, meta: { ...r.meta, paid_at: new Date().toISOString() } })
    .eq('id', r.id).eq('status', 'pending').select('id')
  if (!won?.length) return
  const m = r.meta
  const cur = String(m.currency)
  const isOrder = r.category === 'lw_order'
  const day = new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10)

  // Stock out of the seller's warehouse.
  if (isOrder) {
    for (const l of m.lines || []) for (const { id, key: k } of lineParts(l)) {
      const { data: p } = await supabase.from('records').select('meta').eq('id', id).maybeSingle()
      if (!p) continue
      const stock = { id: {}, my: {}, ...(p.meta?.stock || {}) }
      stock[m.side] = { ...(stock[m.side] || {}), [k]: Math.max(0, Number(stock[m.side]?.[k] ?? 0) - Number(l.qty)) }
      await supabase.from('records').update({ meta: { ...p.meta, stock } }).eq('id', id)
    }
  }

  // The waitlist code is spent once the order is paid.
  if (isOrder && m.code && m.discount_kind === 'code') await markLwCodeUsed(String(m.code), String(m.ref)).catch(e => console.error('[LEGERE] code:', e))

  // Money: Cash In in RM (Rupiah converted at today's rate; the real amount stays on the row).
  const rm = m.charge ? Number(m.charge.amount) : cur === 'IDR' ? myrFromIdr(Number(r.amount), await lwRates()) : Number(r.amount)
  const what = isOrder ? `order ${m.ref}` : `studio ${offerOf(m.offer)?.key || ''} ${m.ref}`
  const { error } = await supabase.from('records').insert({
    category: 'cash_in', title: `Légère Wear: ${what}`.slice(0, 300), amount: rm, status: 'paid', due_date: day,
    meta: { customer: m.customer || r.title, email: m.email || undefined, business: 'store', order_id: m.ref, source: 'website', original_amount: Number(r.amount), original_currency: cur, seller: m.side, country: m.country },
  })
  if (error && (error as { code?: string }).code !== '23505') console.error('[LEGERE] cash in:', error.message)

  // CRM: the buyer becomes (or stays) a customer; their waitlist lead is marked closed.
  const email = String(m.email || '')
  const name = String(m.customer || r.title)
  if (isEmail(email) || m.phone) {
    const q = supabase.from('records').select('id,meta').eq('category', 'customer').eq('meta->>business', 'store')
    const { data: cust } = await (isEmail(email) ? q.eq('meta->>email', email) : q.eq('meta->>phone', m.phone)).limit(1)
    if (cust?.length) {
      const cm = cust[0].meta || {}
      await supabase.from('records').update({ meta: { ...cm, orders: (Number(cm.orders) || 0) + 1, last_order: m.ref } }).eq('id', cust[0].id)
    } else {
      await supabase.from('records').insert({
        category: 'customer', title: name, status: 'active', amount: 0,
        meta: { email: email || undefined, phone: m.phone || undefined, country: m.country, business: 'store', source: 'Légère Wear', orders: 1, last_order: m.ref, address: m.address },
      })
    }
    if (isEmail(email)) await supabase.from('records').update({ status: 'closed' }).eq('category', 'lead').eq('meta->>business', 'store').eq('meta->>email', email).in('status', ['new', 'contacted'])
  }

  const owner = process.env.OWNER_CHAT_ID?.trim()
  if (owner) {
    const head = isOrder ? `🛍️ Légère Wear order PAID: ${money(Number(r.amount), cur)}${m.charge ? ` (${fmtMYR(m.charge.amount)} to your Malaysian Xendit)` : ''}` : `🧘‍♀️ Légère studio PAID: ${money(Number(r.amount), cur)}`
    const detail = isOrder
      ? (m.lines || []).map((l: any) => `• ${escHtml(l.name)} ${l.opt ? escHtml(l.opt.en) : `${l.colour ? COLOURS[l.colour]?.name.en : ''} ${l.size || ''}`} ×${l.qty}`).join('\n') + `\nShip from ${m.side === 'id' ? 'Indonesia' : 'Malaysia'} to ${m.country}${m.free_tote ? ' (+ free tote)' : ''}`
      : `${offerOf(m.offer)?.key}${m.date ? ` · ${m.date} ${m.slot} WIB` : ''}`
    await sendMessage(owner, `${head}\n${escHtml(name)} · ${m.ref}\n${detail}`).catch(() => undefined)
  }
  if (isEmail(email)) await receipt(r, m).catch(e => console.error('[LEGERE] receipt:', e))
  // (No cache refresh needed: the dashboard pages read fresh on every visit, and this
  // also runs while the thank-you page is drawing, where refreshing is not allowed.)
}

async function receipt(r: Row, m: Record<string, any>) {
  const lang = asLLang(m.lang)
  const t = LTEXT[lang]
  const cur = String(m.currency)
  const isOrder = r.category === 'lw_order'
  const rows: [string, string][] = isOrder
    ? (m.lines || []).map((l: any) => [`${l.name}${l.opt ? ' · ' + (l.opt[lang] || l.opt.en) : `${l.colour ? ' · ' + (COLOURS[l.colour]?.name[lang] || l.colour) : ''}${l.size ? ' · ' + l.size : ''}`} × ${l.qty}`, money(l.total, cur)])
    : [[`${t.offers[m.offer]?.t || m.offer}${m.date ? ` · ${m.date} ${m.slot} WIB` : ''}`, money(Number(r.amount), cur)]]
  if (isOrder && Number(m.discount) > 0) rows.push([m.discount_kind === 'code' ? t.disc_code : t.disc_set, '− ' + money(Number(m.discount), cur)])
  if (isOrder) rows.push([t.ship_rates_t, money(Number(m.shipping || 0), cur)])
  if (m.free_tote) rows.push([t.ck_tote, money(0, cur)])
  const total = money(Number(r.amount), cur)
  const charged = m.charge ? `${t.ck_charge} ${fmtMYR(m.charge.amount)}.` : ''
  const subject = `${t.rc_subject} ${m.ref}`
  const html = `<div style="font-family:Georgia,serif;max-width:520px;margin:auto;color:#1A1A1A;background:#F5F1EB;padding:28px">
<div style="text-align:center;color:#C8A87C;letter-spacing:4px;font-size:20px">LÉGÈRE WEAR</div>
<div style="text-align:center;color:#8FA998;letter-spacing:2px;font-size:11px;margin-bottom:22px">House of REVA</div>
<p style="font-size:18px;color:#6B4E3D">${escHtml(t.rc_hello)} ${escHtml(String(m.customer || r.title))},</p>
<p style="font-family:Arial,sans-serif;font-size:14px;color:#5E5650">${escHtml(isOrder ? t.rc_order : t.rc_booking)}</p>
<table style="width:100%;font-family:Arial,sans-serif;font-size:14px;border-collapse:collapse">${rows.map(([a, b]) => `<tr><td style="padding:6px 0;border-bottom:1px solid #E3D9CC">${escHtml(a)}</td><td style="padding:6px 0;border-bottom:1px solid #E3D9CC;text-align:right">${escHtml(b)}</td></tr>`).join('')}
<tr><td style="padding:10px 0;font-weight:bold">Total</td><td style="padding:10px 0;text-align:right;font-weight:bold">${escHtml(total)}</td></tr></table>
${charged ? `<p style="font-family:Arial,sans-serif;font-size:12px;color:#5E5650">${escHtml(charged)}</p>
` : ''}<p style="font-family:Arial,sans-serif;font-size:12px;color:#5E5650">${escHtml(t.rc_ref)} ${escHtml(m.ref)}</p>
<p style="font-style:italic;color:#5F7A68;text-align:center;margin-top:26px">Some weights aren't on the bar.</p></div>`
  const text = `${t.rc_hello} ${m.customer || r.title},\n${isOrder ? t.rc_order : t.rc_booking}\n\n${rows.map(([a, b]) => `${a}: ${b}`).join('\n')}\nTotal: ${total}\n${charged ? charged + '\n' : ''}${t.rc_ref} ${m.ref}`
  await sendEmail(String(m.email), subject, html, text, { fromName: 'Légère Wear', replyTo: 'hello@legerewear.com' })
}

// ---- after the sale: the "on its way" email with the tracking number ----
const SHIP_TEXT = {
  en: { subject: 'Your Légère Wear order is on its way', body: 'Your order has been sent. You can follow it with this tracking number:', courier: 'Courier', track: 'Track your parcel' },
  ms: { subject: 'Pesanan Légère Wear anda sudah dihantar', body: 'Pesanan anda sudah dihantar. Anda boleh menjejakinya dengan nombor penjejakan ini:', courier: 'Kurier', track: 'Jejak bungkusan anda' },
  id: { subject: 'Pesanan Légère Wear kamu sedang dikirim', body: 'Pesananmu sudah dikirim. Kamu bisa melacaknya dengan nomor resi ini:', courier: 'Kurir', track: 'Lacak paketmu' },
}
export async function shippedEmail(r: Row): Promise<boolean> {
  const m = r.meta || {}
  if (!isEmail(m.email) || !m.tracking) return false
  const lang = asLLang(m.lang)
  const t = SHIP_TEXT[lang]
  const link = typeof m.tracking_url === 'string' && /^https:\/\//.test(m.tracking_url) ? m.tracking_url : ''
  const html = `<div style="font-family:Georgia,serif;max-width:520px;margin:auto;color:#1A1A1A;background:#F5F1EB;padding:28px">
<div style="text-align:center;color:#C8A87C;letter-spacing:4px;font-size:20px">LÉGÈRE WEAR</div>
<div style="text-align:center;color:#8FA998;letter-spacing:2px;font-size:11px;margin-bottom:22px">House of REVA</div>
<p style="font-size:18px;color:#6B4E3D">${escHtml(LTEXT[lang].rc_hello)} ${escHtml(String(m.customer || r.title))},</p>
<p style="font-family:Arial,sans-serif;font-size:14px;color:#5E5650">${escHtml(t.body)}</p>
<p style="font-family:Arial,sans-serif;font-size:20px;letter-spacing:1px;text-align:center;background:#fff;border:1px solid #E3D9CC;border-radius:10px;padding:14px">${escHtml(String(m.tracking))}</p>
${m.courier ? `<p style="font-family:Arial,sans-serif;font-size:13px;color:#5E5650;text-align:center">${escHtml(t.courier)}: ${escHtml(String(m.courier))}</p>` : ''}
${link ? `<p style="text-align:center"><a href="${escHtml(link)}" style="display:inline-block;background:#8FA998;color:#fff;text-decoration:none;font-family:Arial,sans-serif;font-size:13px;letter-spacing:1px;padding:11px 22px;border-radius:999px">${escHtml(t.track)}</a></p>` : ''}
<p style="font-family:Arial,sans-serif;font-size:12px;color:#5E5650">${escHtml(LTEXT[lang].rc_ref)} ${escHtml(String(m.ref))}</p>
<p style="font-style:italic;color:#5F7A68;text-align:center;margin-top:26px">Move. Breathe. Grow.</p></div>`
  const text = `${LTEXT[lang].rc_hello} ${m.customer || r.title},\n${t.body}\n${m.tracking}${m.courier ? ` (${m.courier})` : ''}${link ? `\n${link}` : ''}\n${LTEXT[lang].rc_ref} ${m.ref}`
  const res = await sendEmail(String(m.email), `${t.subject} · ${m.ref}`, html, text, { fromName: 'Légère Wear', replyTo: 'hello@legerewear.com' }).catch(() => null)
  return !!res?.ok
}
