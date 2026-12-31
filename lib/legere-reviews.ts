import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { supabase, supabaseConfigured } from './supabase'
import { escHtml, isEmail, sendEmail } from './email'
import { coverUrl } from './shop'
import { isRefLW } from './legere'
import { asLLang } from './legere-text'

// Reviews: only real buyers. When an order is marked Delivered, the buyer gets an email with a
// private link (/review/LW…?k=…). Each review is a 'lw_review' record: status 'pending' until
// you approve it in the dashboard, then 'approved' (shows on the product page) or 'hidden'.

const SITE = 'https://www.legerewear.com'
const secret = () => process.env.REVIEW_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || 'dev'
export const reviewKey = (ref: string) => createHmac('sha256', secret()).update('lw-review:' + ref).digest('base64url').slice(0, 22)
export function reviewKeyOk(ref: string, k: unknown): boolean {
  if (!isRefLW(ref) || typeof k !== 'string') return false
  const a = Buffer.from(reviewKey(ref)), b = Buffer.from(k)
  return a.length === b.length && timingSafeEqual(a, b)
}
export const reviewLink = (ref: string) => `${SITE}/review/${ref}?k=${reviewKey(ref)}`

export type LwReview = {
  id: number; productId: number; stars: number; text: string; name: string; country: string; size: string
  photos: string[]; created: string; status: 'pending' | 'approved' | 'hidden'; ref: string
}
const toReview = (r: any): LwReview => ({
  id: r.id, productId: Number(r.meta?.product_id), stars: Number(r.amount) || 0, text: String(r.meta?.text || ''), name: String(r.title || ''),
  country: String(r.meta?.country || ''), size: String(r.meta?.size || ''), ref: String(r.meta?.order_ref || ''),
  photos: ((r.meta?.photos || []) as string[]).map(coverUrl).filter((u): u is string => !!u), created: r.created_at, status: r.status,
})

/** Approved reviews for one product (newest first) with the average. */
export async function lwProductReviews(productId: number): Promise<{ list: LwReview[]; avg: number; count: number }> {
  if (!supabaseConfigured) return { list: [], avg: 0, count: 0 }
  const { data } = await supabase.from('records').select('id,title,status,amount,created_at,meta').eq('category', 'lw_review')
    .eq('status', 'approved').eq('meta->>product_id', String(productId)).order('created_at', { ascending: false }).limit(60)
  const list = (data || []).map(toReview)
  const avg = list.length ? Math.round((list.reduce((s, r) => s + r.stars, 0) / list.length) * 10) / 10 : 0
  return { list, avg, count: list.length }
}

/** Every product's average and count, for stars on the shop cards. */
export async function lwReviewStats(): Promise<Record<number, { avg: number; count: number }>> {
  if (!supabaseConfigured) return {}
  const { data } = await supabase.from('records').select('amount,meta').eq('category', 'lw_review').eq('status', 'approved').limit(2000)
  const acc: Record<number, { sum: number; count: number }> = {}
  for (const r of data || []) { const id = Number(r.meta?.product_id); (acc[id] ||= { sum: 0, count: 0 }); acc[id].sum += Number(r.amount) || 0; acc[id].count++ }
  return Object.fromEntries(Object.entries(acc).map(([id, v]) => [id, { avg: Math.round((v.sum / v.count) * 10) / 10, count: v.count }]))
}

/** All reviews for the dashboard, waiting ones first. */
export async function lwAllReviews(): Promise<LwReview[]> {
  const { data } = await supabase.from('records').select('id,title,status,amount,created_at,meta').eq('category', 'lw_review').order('created_at', { ascending: false }).limit(500)
  const list = (data || []).map(toReview)
  return [...list.filter(r => r.status === 'pending'), ...list.filter(r => r.status !== 'pending')]
}

/** The order behind a review link, if the link is real and the order has gone out. */
export async function reviewOrder(ref: string, k: unknown) {
  if (!reviewKeyOk(ref, k) || !supabaseConfigured) return null
  const { data } = await supabase.from('records').select('id,title,status,meta').eq('category', 'lw_order').eq('meta->>ref', ref).limit(1)
  const o = data?.[0]
  if (!o || !['shipped', 'delivered'].includes(o.status)) return null
  const { data: done } = await supabase.from('records').select('meta').eq('category', 'lw_review').eq('meta->>order_ref', ref)
  const reviewed = (done || []).map(d => Number(d.meta?.product_id))
  const ids = [...new Set(((o.meta?.lines || []) as any[]).map(l => Number(l.id)))]
  return { order: o, ids, reviewed }
}

const TXT = {
  en: { subject: 'How do you like your Légère Wear?', hello: 'Hi', body: 'Your order has arrived. We would love to know how it fits and feels. Your review helps other women choose with confidence.', btn: 'Write a review', foot: 'It takes one minute. You can add a photo of you wearing it if you like.' },
  ms: { subject: 'Bagaimana Légère Wear anda?', hello: 'Hai', body: 'Pesanan anda sudah sampai. Kami ingin tahu bagaimana saiz dan rasanya. Ulasan anda membantu wanita lain memilih dengan yakin.', btn: 'Tulis ulasan', foot: 'Hanya satu minit. Anda boleh tambah gambar anda memakainya jika mahu.' },
  id: { subject: 'Bagaimana Légère Wear kamu?', hello: 'Hai', body: 'Pesananmu sudah sampai. Kami ingin tahu bagaimana ukuran dan rasanya. Ulasanmu membantu perempuan lain memilih dengan yakin.', btn: 'Tulis ulasan', foot: 'Cuma satu menit. Kamu bisa menambahkan foto saat memakainya kalau mau.' },
}

/** "How do you like it?" email with the private review link. */
export async function reviewEmail(m: Record<string, any>, fallbackName: string): Promise<boolean> {
  if (!isEmail(m.email) || !isRefLW(m.ref)) return false
  const t = TXT[asLLang(m.lang)]
  const name = String(m.customer || fallbackName).split(' ')[0]
  const link = `${reviewLink(m.ref)}&utm_source=email`
  const html = `<div style="font-family:Georgia,serif;max-width:520px;margin:auto;color:#1A1A1A;background:#F5F1EB;padding:28px">
<div style="text-align:center;color:#C8A87C;letter-spacing:4px;font-size:20px">LÉGÈRE WEAR</div>
<div style="text-align:center;color:#8FA998;letter-spacing:2px;font-size:11px;margin-bottom:22px">House of REVA</div>
<p style="font-size:18px;color:#6B4E3D">${escHtml(t.hello)} ${escHtml(name)},</p>
<p style="font-family:Arial,sans-serif;font-size:14px;color:#5E5650;line-height:1.6">${escHtml(t.body)}</p>
<p style="text-align:center;font-size:26px;color:#C8A87C;letter-spacing:4px;margin:18px 0">★★★★★</p>
<p style="text-align:center;margin:20px 0"><a href="${escHtml(link)}" style="display:inline-block;background:#8FA998;color:#fff;text-decoration:none;font-family:Arial,sans-serif;font-size:13px;letter-spacing:1px;padding:12px 26px;border-radius:999px">${escHtml(t.btn)}</a></p>
<p style="font-family:Arial,sans-serif;font-size:12px;color:#8A817A;text-align:center">${escHtml(t.foot)}</p>
<p style="font-style:italic;color:#5F7A68;text-align:center;margin-top:22px">Move. Breathe. Grow.</p></div>`
  const res = await sendEmail(String(m.email), t.subject, html, `${t.hello} ${name},\n${t.body}\n${link}\n\n${t.foot}`, { fromName: 'Légère Wear', replyTo: 'hello@legerewear.com' }).catch(() => null)
  return !!res?.ok
}
