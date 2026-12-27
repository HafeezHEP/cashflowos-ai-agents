import 'server-only'
import { supabase } from './supabase'
import { emailReady, escHtml, isEmail, sendEmail } from './email'
import { apiBase, downloadToken, shopBase, SHOP_REPLY_TO, toProduct, tokenOk, type Lang } from './shop'

// One follow-up email, 3 days after someone downloads a free sample. Runs from the
// 5-minute reminders job (app/api/cron-reminders). Only people who ticked the email box,
// once per person ever, never after they bought something or asked to stop.
// Lead meta: followup = 'sent' | 'skipped' | 'failed'; email_stop = when they asked to stop.

const DAY = 86_400_000
const MAX_PER_RUN = 10

export const unsubUrl = (base: string, leadId: number) => `${apiBase(base)}/api/shop/unsubscribe?id=${leadId}&t=${downloadToken('unsub:' + leadId)}`
export const unsubOk = (leadId: number, token: unknown) => tokenOk('unsub:' + leadId, token)

type Row = { id: number; category: string; status: string; amount: number | null; meta: Record<string, any> }

/** Every shop lead and order with this email. */
async function rowsFor(email: string): Promise<Row[]> {
  const { data, error } = await supabase.from('records').select('id, category, status, amount, meta')
    .in('category', ['lead', 'shop_order']).eq('meta->>business', 'digital').eq('meta->>email', email).limit(1000)
  if (error) throw new Error(error.message)
  return (data ?? []) as Row[]
}

/** Turns off marketing emails for a lead's email address, on all its rows. */
export async function stopEmails(leadId: number): Promise<boolean> {
  const { data: lead } = await supabase.from('records').select('meta').eq('id', leadId).eq('category', 'lead').maybeSingle()
  const email = lead?.meta?.email
  if (!isEmail(email)) return false
  const at = new Date().toISOString()
  const done = await Promise.all((await rowsFor(email)).map(r =>
    supabase.from('records').update({ meta: { ...r.meta, marketing_ok: false, email_stop: at } }).eq('id', r.id)))
  return done.length > 0 && done.every(d => !d.error)
}

export function shouldSkip(rows: Pick<Row, 'category' | 'status' | 'amount' | 'meta'>[]): boolean {
  return rows.some(r =>
    r.meta.email_stop || r.meta.followup === 'sent' || r.meta.followup === 'failed' ||
    (r.category === 'shop_order' && r.status === 'paid' && Number(r.amount) > 0))
}

export async function sampleFollowups(now = Date.now()): Promise<{ sent: number; skipped: number; failed: number }> {
  const out = { sent: 0, skipped: 0, failed: 0 }
  const hour = new Date(now + 8 * 3_600_000).getUTCHours() // Malaysia time
  if (!emailReady() || hour < 9 || hour >= 21) return out

  // Older than 10 days is too late to say "a few days ago".
  const { data, error } = await supabase.from('records').select('id, title, meta').eq('category', 'lead')
    .ilike('meta->>source', '%(free sample)%').eq('meta->>marketing_ok', 'true').is('meta->>followup', null)
    .lte('created_at', new Date(now - 3 * DAY).toISOString()).gte('created_at', new Date(now - 10 * DAY).toISOString())
    .order('created_at').limit(MAX_PER_RUN)
  if (error) throw new Error(error.message)

  const base = shopBase()
  for (const lead of data ?? []) {
    const m = lead.meta as Record<string, any>
    const { data: prod } = await supabase.from('records').select('id, title, status, amount, meta').eq('id', Number(m.product_id) || 0).eq('category', 'shop_product').maybeSingle()
    const p = prod ? toProduct(prod) : null
    const skip = !p?.live || !isEmail(m.email) || shouldSkip(await rowsFor(m.email))

    // Mark it BEFORE sending, so two runs never both send and a failed send is not repeated.
    const { data: claimed } = await supabase.from('records').update({ meta: { ...m, followup: skip ? 'skipped' : 'sent', followup_at: new Date().toISOString() } })
      .eq('id', lead.id).is('meta->>followup', null).eq('meta->>marketing_ok', 'true').select('id')
    if (!claimed?.length) continue
    if (skip || !p) { out.skipped++; continue }

    const lang: Lang = m.lang === 'ms' ? 'ms' : 'en'
    const stop = unsubUrl(base, lead.id)
    const mail = followupEmail({ name: lead.title, product: lang === 'ms' ? p.titleMs : p.title, lang, productUrl: `${base}/p/${p.slug}`, stopUrl: stop })
    const r = await sendEmail(m.email, mail.subject, mail.html, mail.text, {
      replyTo: SHOP_REPLY_TO,
      headers: { 'List-Unsubscribe': `<${stop}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
    })
    if (r.ok) { out.sent++; continue }
    out.failed++
    await supabase.from('records').update({ meta: { ...m, followup: 'failed', followup_at: new Date().toISOString() } }).eq('id', lead.id)
  }
  return out
}

export function followupEmail(o: { name: string; product: string; lang: Lang; productUrl: string; stopUrl: string }) {
  const ms = o.lang === 'ms'
  const product = o.product.split(/ [–—] /)[0] // "Ramadan Kids Pack – Fasting Chart, …" → "Ramadan Kids Pack"
  const hello = ms ? `Hai ${o.name},` : `Hi ${o.name},`
  const subject = ms ? 'Dah cuba halaman contoh?' : 'Did you try the sample yet?'
  const [a, b] = ms
    ? ['Beberapa hari lepas, anda memuat turun halaman contoh ', '. Dah cetak?']
    : ['A few days ago you downloaded sample pages from ', '. Have you printed them yet?']
  const tip = ms
    ? 'Kalau belum, cuba cara mudah ini: cetak satu halaman, duduk dengan anak atau murid selama 10 minit, dan berhenti semasa mereka masih mahu lagi.'
    : 'If not, here is a quick way to start: print one page, sit with your child or pupils for 10 minutes, and stop while they still want more.'
  const more = ms ? 'Kalau suka contoh itu, pakej penuh ada di sini:' : 'If you liked the sample, the full pack is here:'
  const btn = ms ? 'Lihat pakej penuh' : 'See the full pack'
  const ask = ms
    ? 'Tak pasti pakej mana yang sesuai? Balas dengan tahun anak atau murid anda dan saya akan cadangkan satu.'
    : "Not sure which pack fits? Reply with your child's or pupils' year and I will suggest one."
  const why = ms
    ? 'Anda menerima e-mel ini kerana anda menanda kotak untuk menerima lembaran kerja baharu dan tip mengajar. Balas STOP dan kami tidak akan menghantar e-mel lagi.'
    : 'You get this email because you ticked “Email me new worksheets and teaching tips”. Reply STOP and we will not email you again.'
  const stop = ms ? 'Berhenti melanggan' : 'Unsubscribe'
  const para = (s: string) => `<p style="margin:0 0 16px;color:#C9C5BB;font-size:15px;line-height:1.55">${s}</p>`
  const html = `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#0E0F12;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0E0F12;padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#17181C;border-radius:16px;overflow:hidden;border:1px solid #2A2B30">
<tr><td style="padding:20px 26px;border-bottom:1px solid #2A2B30;color:#E3C46B;font-size:16px;font-weight:800;letter-spacing:.12em">HIGH END POINT</td></tr>
<tr><td style="padding:26px">
${para(escHtml(hello))}
${para(`${a}<b style="color:#F4F1EA">${escHtml(product)}</b>${b}`)}
${para(escHtml(tip))}
${para(escHtml(more))}
<p style="margin:0 0 20px;text-align:center"><a href="${escHtml(o.productUrl)}" style="display:inline-block;background:#E3C46B;color:#17181C;text-decoration:none;font-weight:800;font-size:15px;padding:13px 28px;border-radius:999px">${btn}</a></p>
<p style="margin:0;color:#C9C5BB;font-size:15px;line-height:1.55">${escHtml(ask)}</p>
</td></tr>
<tr><td style="padding:14px 26px;color:#A5A198;font-size:12px;line-height:1.5;border-top:3px solid #A50016">${why}<br><a href="${escHtml(o.stopUrl)}" style="color:#A5A198">${stop}</a><br>High End Point · shop.highendpoint.com</td></tr>
</table></td></tr></table></body></html>`
  const text = [hello, '', a + product + b, '', tip, '', `${more} ${o.productUrl}`, '', ask, '', why, `${stop}: ${o.stopUrl}`, 'High End Point · shop.highendpoint.com'].join('\n')
  return { subject, html, text }
}
