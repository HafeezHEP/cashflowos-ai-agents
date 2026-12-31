import 'server-only'
import { randomBytes } from 'node:crypto'
import { supabase, supabaseConfigured } from './supabase'
import { escHtml, isEmail, sendEmail } from './email'
import { sendMessage } from './telegram'
import { isLwCode, PRE_LAUNCH } from './legere'
import { asLLang } from './legere-text'

// The waitlist's 15% first-order code: one personal code per waitlist email (meta.code on the
// lead), good once, and only with the email it was made for. It is emailed at launch.

const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' // no 0/O or 1/I/L, so it can be read off a phone
export function newLwCode(): string {
  const b = randomBytes(6)
  return 'REVA-' + [...b].map(x => ABC[x % ABC.length]).join('')
}

export type CodeCheck = { ok: true; leadId: number } | { ok: false; why: 'bad' | 'used' | 'email' }

/** Is this code real, unused and made for this email? */
export async function checkLwCode(raw: unknown, email: string): Promise<CodeCheck> {
  const code = String(raw || '').trim().toUpperCase()
  if (!isLwCode(code) || !supabaseConfigured) return { ok: false, why: 'bad' }
  const { data } = await supabase.from('records').select('id,meta').eq('category', 'lead')
    .eq('meta->>list', 'legere_waitlist').eq('meta->>code', code).limit(1)
  const lead = data?.[0]
  if (!lead) return { ok: false, why: 'bad' }
  if (lead.meta?.code_used) return { ok: false, why: 'used' }
  if (!isEmail(email) || String(lead.meta?.email || '').toLowerCase() !== email.trim().toLowerCase()) return { ok: false, why: 'email' }
  return { ok: true, leadId: lead.id }
}

/** After payment: the code can't be used again. */
export async function markLwCodeUsed(code: string, ref: string) {
  const { data } = await supabase.from('records').select('id,meta').eq('category', 'lead')
    .eq('meta->>list', 'legere_waitlist').eq('meta->>code', code).limit(1)
  const lead = data?.[0]
  if (lead && !lead.meta?.code_used) await supabase.from('records').update({ meta: { ...lead.meta, code_used: ref, code_used_at: new Date().toISOString() } }).eq('id', lead.id)
}

/** Give a code to every waitlist lead that has none yet. Returns how many got one. */
export async function fillLwCodes(): Promise<number> {
  const { data } = await supabase.from('records').select('id,meta').eq('category', 'lead').eq('meta->>list', 'legere_waitlist').is('meta->>code', null).limit(1000)
  let n = 0
  for (const l of data || []) {
    const { error } = await supabase.from('records').update({ meta: { ...l.meta, code: newLwCode() } }).eq('id', l.id)
    if (!error) n++
  }
  return n
}

const SITE = 'https://www.legerewear.com'
const TXT = {
  en: { subject: "We're open: your 15% code is inside", hello: 'The wait is over!', body: 'Légère Wear is now open. Thank you for joining the waitlist early: here is your personal code for 15% off your first order.', how: 'Type it in your bag at checkout, with this same email. It works once.', btn: 'Shop now', foot: 'You get this email because you joined the Légère Wear waitlist.' },
  ms: { subject: 'Kami sudah dibuka: kod 15% anda di dalam', hello: 'Penantian sudah tamat!', body: 'Légère Wear kini dibuka. Terima kasih kerana menyertai senarai menunggu awal: ini kod peribadi anda untuk diskaun 15% bagi pesanan pertama.', how: 'Taip kod ini dalam beg anda semasa checkout, dengan e-mel yang sama. Ia boleh digunakan sekali.', btn: 'Beli sekarang', foot: 'Anda menerima e-mel ini kerana anda menyertai senarai menunggu Légère Wear.' },
  id: { subject: 'Kami sudah buka: kode 15% kamu ada di dalam', hello: 'Penantian sudah selesai!', body: 'Légère Wear sekarang sudah buka. Terima kasih sudah bergabung lebih awal di daftar tunggu: ini kode pribadimu untuk diskon 15% pesanan pertama.', how: 'Ketik kode ini di tas belanja saat checkout, dengan email yang sama. Berlaku sekali.', btn: 'Belanja sekarang', foot: 'Kamu menerima email ini karena bergabung di daftar tunggu Légère Wear.' },
}

/** The launch email with each person's code. Sends up to `max` a click; press again for the rest. */
export async function sendLwLaunchCodes(max = 40): Promise<{ sent: number; left: number; error?: string }> {
  if (PRE_LAUNCH) return { sent: 0, left: 0, error: 'The shop is not open yet (PRE_LAUNCH is on). Open the shop first, then send this.' }
  if (!supabaseConfigured) return { sent: 0, left: 0, error: 'Database is not connected.' }
  await fillLwCodes()
  const { data } = await supabase.from('records').select('id,meta').eq('category', 'lead').eq('meta->>list', 'legere_waitlist').is('meta->>code_sent', null).limit(1000)
  const todo = (data || []).filter(l => l.meta?.code && isEmail(l.meta?.email) && l.meta?.marketing_ok !== false)
  let sent = 0
  for (const l of todo.slice(0, max)) {
    const m = l.meta
    const t = TXT[asLLang(m.lang)]
    const html = `<div style="font-family:Georgia,serif;max-width:520px;margin:auto;color:#1A1A1A;background:#F5F1EB;padding:28px">
<div style="text-align:center;color:#C8A87C;letter-spacing:4px;font-size:20px">LÉGÈRE WEAR</div>
<div style="text-align:center;color:#8FA998;letter-spacing:2px;font-size:11px;margin-bottom:22px">House of REVA</div>
<p style="font-size:20px;color:#6B4E3D">${escHtml(t.hello)}</p>
<p style="font-family:Arial,sans-serif;font-size:14px;color:#5E5650;line-height:1.6">${escHtml(t.body)}</p>
<p style="text-align:center;margin:22px 0"><span style="display:inline-block;border:2px dashed #C8A87C;border-radius:10px;padding:12px 22px;font-family:Arial,sans-serif;font-size:22px;letter-spacing:3px;color:#6B4E3D;background:#fff">${escHtml(m.code)}</span></p>
<p style="font-family:Arial,sans-serif;font-size:13px;color:#5E5650;text-align:center">${escHtml(t.how)}</p>
<p style="text-align:center;margin:24px 0"><a href="${SITE}/shop?utm_source=email" style="display:inline-block;background:#8FA998;color:#fff;text-decoration:none;font-family:Arial,sans-serif;font-size:13px;letter-spacing:1px;padding:12px 26px;border-radius:999px">${escHtml(t.btn)}</a></p>
<p style="font-family:Arial,sans-serif;font-size:11px;color:#8A817A">${escHtml(t.foot)}</p>
<p style="font-style:italic;color:#5F7A68;text-align:center;margin-top:22px">Move. Breathe. Grow.</p></div>`
    const res = await sendEmail(String(m.email), t.subject, html, `${t.hello}\n${t.body}\n\n${m.code}\n${t.how}\n${SITE}/shop?utm_source=email\n\n${t.foot}`, { fromName: 'Légère Wear', replyTo: 'hello@legerewear.com' }).catch(() => null)
    if (!res?.ok) continue
    sent++
    await supabase.from('records').update({ meta: { ...m, code_sent: new Date().toISOString() } }).eq('id', l.id)
    await new Promise(r => setTimeout(r, 300)) // stay under the email service's per-second limit
  }
  const left = Math.max(0, todo.length - sent)
  const owner = process.env.OWNER_CHAT_ID?.trim()
  if (owner && sent) await sendMessage(owner, `🎉 Légère Wear launch email sent to ${sent} waitlist ${sent === 1 ? 'person' : 'people'}${left ? ` (${left} still to send)` : ''}.`).catch(() => undefined)
  return { sent, left }
}
