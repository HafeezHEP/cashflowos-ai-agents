import 'server-only'
import { randomBytes } from 'node:crypto'
import { supabase, supabaseConfigured } from './supabase'
import { escHtml, isEmail, sendEmail } from './email'
import { sendMessage } from './telegram'
import { isLwCode, PRE_LAUNCH } from './legere'
import { asLLang, EARLY_BIRD_PCT, LTEXT, shareHref, type LLang } from './legere-text'

// The waitlist's 15% first-order code: one personal code per waitlist email (meta.code on the
// lead), good once, and only with the email it was made for. It is emailed at launch.

const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' // no 0/O or 1/I/L, so it can be read off a phone
/** A new code that nobody on the waitlist has yet. */
export async function newLwCode(): Promise<string> {
  for (;;) {
    const code = 'REVA-' + [...randomBytes(6)].map(x => ABC[x % ABC.length]).join('')
    const { data } = await supabase.from('records').select('id').eq('category', 'lead').eq('meta->>list', 'legere_waitlist').eq('meta->>code', code).limit(1)
    if (!data?.length) return code
  }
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

/** After payment: the code can't be used again. Two payment pages open at once can both be paid, so tell the owner. */
export async function markLwCodeUsed(code: string, ref: string) {
  const { data } = await supabase.from('records').select('id,meta').eq('category', 'lead')
    .eq('meta->>list', 'legere_waitlist').eq('meta->>code', code).limit(1)
  const lead = data?.[0]
  const owner = process.env.OWNER_CHAT_ID?.trim()
  if (owner && lead?.meta?.code_used && lead.meta.code_used !== ref) await sendMessage(owner, `⚠️ Légère Wear: code ${code} was paid with twice, on orders ${lead.meta.code_used} and ${ref}. Check the second one before you ship.`).catch(() => undefined)
  if (lead && !lead.meta?.code_used) await supabase.from('records').update({ meta: { ...lead.meta, code_used: ref, code_used_at: new Date().toISOString() } }).eq('id', lead.id)
}

/** Give a code to every waitlist lead that has none yet. Returns how many got one. */
export async function fillLwCodes(): Promise<number> {
  const { data } = await supabase.from('records').select('id,meta').eq('category', 'lead').eq('meta->>list', 'legere_waitlist').is('meta->>code', null).limit(1000)
  let n = 0
  for (const l of data || []) {
    const { error } = await supabase.from('records').update({ meta: { ...l.meta, code: await newLwCode() } }).eq('id', l.id)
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

const WELCOME = {
  en: { subject: "You're on the list 🤍", hello: 'Thank you for coming.', body: 'You remember everyone. Today you kept a place for yourself.', saved: `Your ${EARLY_BIRD_PCT}% is saved.`, how: 'Our first collection is being made now. When we open, we will email your personal code for your first order. There is nothing else you need to do.', img: 'A cream House of REVA gift box with folded fabric', cap: 'Design preview. The final box may look a little different.', share: 'Know a friend who carries too much?', foot: 'You get this email because you joined the Légère Wear waitlist.', stop: 'Unsubscribe' },
  ms: { subject: 'Anda sudah dalam senarai 🤍', hello: 'Terima kasih kerana datang.', body: 'Anda ingat semua orang. Hari ini, anda simpan satu tempat untuk diri sendiri.', saved: `Diskaun ${EARLY_BIRD_PCT}% anda sudah disimpan.`, how: 'Koleksi pertama kami sedang disiapkan. Apabila kami buka, kami akan e-mel kod peribadi untuk pesanan pertama anda. Anda tak perlu buat apa-apa lagi.', img: 'Kotak hadiah House of REVA berwarna krim dengan kain berlipat', cap: 'Pratonton reka bentuk. Kotak sebenar mungkin sedikit berbeza.', share: 'Ada kawan yang memikul terlalu banyak?', foot: 'Anda menerima e-mel ini kerana anda menyertai senarai menunggu Légère Wear.', stop: 'Berhenti melanggan' },
  id: { subject: 'Kamu sudah masuk daftar 🤍', hello: 'Terima kasih sudah datang.', body: 'Kamu selalu ingat semua orang. Hari ini, kamu menyimpan satu tempat untuk dirimu sendiri.', saved: `Diskon ${EARLY_BIRD_PCT}% kamu sudah disimpan.`, how: 'Koleksi pertama kami sedang dibuat. Saat kami buka, kami akan mengirim kode pribadi untuk pesanan pertamamu lewat email. Kamu tidak perlu melakukan apa-apa lagi.', img: 'Kotak hadiah House of REVA warna krem dengan kain terlipat', cap: 'Pratinjau desain. Kotak aslinya mungkin sedikit berbeda.', share: 'Punya teman yang memikul terlalu banyak?', foot: 'Kamu menerima email ini karena bergabung di daftar tunggu Légère Wear.', stop: 'Berhenti berlangganan' },
}

/** The welcome email. No name in it: anyone can type anything into that box, for any address. */
export function lwWelcomeEmail(lang: LLang) {
  const t = WELCOME[lang]
  const stop = 'mailto:hello@legerewear.com?subject=Unsubscribe'
  const p = 'font-family:Arial,sans-serif;font-size:15px;color:#5E5650;line-height:1.7;text-align:center'
  const html = `<div style="font-family:Georgia,serif;max-width:520px;margin:auto;color:#1A1A1A;background:#F5F1EB;padding:32px 28px">
<div style="text-align:center;color:#8A6D3B;letter-spacing:4px;font-size:20px">LÉGÈRE WEAR</div>
<div style="text-align:center;color:#5F7A68;letter-spacing:2px;font-size:11px;margin-bottom:24px">House of REVA</div>
<img src="${SITE}/legere/home/gift-box.jpg" alt="${escHtml(t.img)}" width="464" style="display:block;width:100%;height:auto;border-radius:12px">
<p style="font-family:Arial,sans-serif;font-size:11px;color:#756C65;text-align:center;margin:8px 0 0">${escHtml(t.cap)}</p>
<p style="font-size:26px;color:#6B4E3D;text-align:center;margin:26px 0 10px">${escHtml(t.hello)}</p>
<p style="${p};margin:0 0 22px">${escHtml(t.body)}</p>
<p style="font-size:19px;font-style:italic;color:#5F7A68;text-align:center;margin:0 0 10px">${escHtml(t.saved)}</p>
<p style="${p};margin:0">${escHtml(t.how)}</p>
<p style="${p};margin:30px 0 14px;padding-top:24px;border-top:1px solid #E3D9CB">${escHtml(t.share)}</p>
<p style="text-align:center;margin:0 0 26px"><a href="${escHtml(shareHref(lang))}" style="display:inline-block;background:#5F7A68;color:#fff;text-decoration:none;font-family:Arial,sans-serif;font-size:13px;letter-spacing:1px;padding:13px 28px;border-radius:999px">${escHtml(LTEXT[lang].share_btn)}</a></p>
<p style="font-style:italic;color:#5F7A68;text-align:center;margin:0 0 20px">Move. Breathe. Grow.</p>
<p style="font-family:Arial,sans-serif;font-size:11px;color:#756C65;text-align:center;line-height:1.6;margin:0">${escHtml(t.foot)}<br><a href="${stop}" style="color:#756C65">${escHtml(t.stop)}</a></p></div>`
  const text = `${t.hello}\n${t.body}\n\n${t.saved}\n${t.how}\n\n${t.share}\n${shareHref(lang)}\n\n${t.foot}\n${t.stop}: hello@legerewear.com`
  return { subject: t.subject, html, text, headers: { 'List-Unsubscribe': `<${stop}>` } }
}

/** Sent once, when a new email joins before launch. After launch the words are no longer true, so it stops. */
export async function sendLwWelcome(email: string, lang: LLang): Promise<boolean> {
  if (!PRE_LAUNCH) return true
  const m = lwWelcomeEmail(lang)
  const res = await sendEmail(email, m.subject, m.html, m.text, { fromName: 'Légère Wear', replyTo: 'hello@legerewear.com', headers: m.headers })
  return res.ok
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
