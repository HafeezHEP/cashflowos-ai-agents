import 'server-only'
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { supabase, supabaseConfigured } from './supabase'
import { sendMessage } from './telegram'
import { escHtml, isEmail, sendEmail } from './email'
import { chipReady, purchaseStatus } from './chip'

// ============================================================
// HEP Digital Shop (shop.highendpoint.com) — the brain.
//
// Products : records rows, category 'shop_product' (edited on the dashboard's
//            "Online Shop" page). status 'live' = on sale, 'draft' = hidden.
// Orders   : records rows, category 'shop_order'. status pending → paid | failed.
// Payment  : ToyyibPay (FPX online banking + cards). Needs TOYYIBPAY_SECRET_KEY and
//            TOYYIBPAY_CATEGORY_CODE; until then the Buy button says "Coming soon".
//            TOYYIBPAY_SANDBOX=1 uses dev.toyyibpay.com for test payments.
// Paid     : one Cash In row (linked to the shop's website row, so the sales feed,
//            the unique order index and the Telegram ping all work), plus an email
//            with the download link.
// Files    : private Supabase Storage bucket 'shop-files'; covers in public 'shop-covers'.
//            Downloads go through /api/shop/file, which checks the order's token and
//            then hands out a 2-minute signed link.
// ============================================================

export const FILES_BUCKET = 'shop-files'
export const COVERS_BUCKET = 'shop-covers'
export const DOWNLOAD_DAYS = 30
export const MAX_DOWNLOADS = 20
export const SHOP_SITE_TITLE = 'HEP Digital Shop'
// Customers who reply to a shop email reach this inbox (Resend inbox on highendpoint.com).
export const SHOP_REPLY_TO = process.env.EMAIL_REPLY_TO?.trim() || 'hello@highendpoint.com'

export type Lang = 'en' | 'ms'
export const KINDS = ['ebook', 'template', 'tool', 'bundle'] as const
export type Kind = (typeof KINDS)[number]

export type Product = {
  id: number
  slug: string
  title: string
  titleMs: string
  kind: Kind
  /** What the buyer pays right now (the launch price while a promo runs). */
  price: number
  /** Crossed-out price shown next to it (the normal price while a promo runs). */
  oldPrice: number | null
  /** The normal price and optional "was" price as saved in the dashboard. */
  normalPrice: number
  listOldPrice: number | null
  /** Running launch promo: its price and last day (YYYY-MM-DD, Malaysia time). */
  promoPrice: number | null
  promoUntil: string | null
  short: string
  shortMs: string
  body: string
  bodyMs: string
  bullets: string[]
  bulletsMs: string[]
  coverUrl: string | null
  /** "Look inside" pictures of real pages (public covers bucket). */
  gallery: string[]
  hasFile: boolean
  fileName: string | null
  live: boolean
  featured: boolean
  sample: boolean
  /** Free sample PDF (a few real pages) in the private files bucket; null when there is none. */
  samplePath: string | null
  sort: number
  /** Slug of another product to suggest on this product's page (meta.upsell). */
  upsell: string | null
  /** RM saved vs buying the parts separately (meta.bundle_save), shown on the upsell box. */
  bundleSave: number
}

const SUPA_URL = (process.env.SUPABASE_URL ?? '').trim().replace(/\/+$/, '').replace(/\/rest\/v\d+$/i, '')

export const coverUrl = (path: unknown) =>
  typeof path === 'string' && path ? `${SUPA_URL}/storage/v1/object/public/${COVERS_BUCKET}/${path.split('/').map(encodeURIComponent).join('/')}` : null

const lines = (v: unknown) => (Array.isArray(v) ? v : typeof v === 'string' ? v.split('\n') : []).map(s => String(s).trim()).filter(Boolean).slice(0, 12)

/**
 * A launch promo lives in meta.promo_price + meta.promo_until (YYYY-MM-DD). It
 * runs until 23:59 Malaysia time on that day; afterwards the normal price (the
 * record's amount) applies again by itself, and meta.cover_after_path (a cover
 * without the promo price badge) replaces the promo cover if one is set.
 */
function activePromo(m: Record<string, any>, normal: number): { price: number; until: string } | null {
  const price = Number(m.promo_price), until = String(m.promo_until || '')
  if (!Number.isFinite(price) || price < 0 || price >= normal || !/^\d{4}-\d{2}-\d{2}$/.test(until)) return null
  const ends = Date.parse(`${until}T23:59:59+08:00`)
  return Number.isFinite(ends) && Date.now() <= ends ? { price, until } : null
}

export function toProduct(r: { id: number; title: string; status: string; amount: number; meta: Record<string, any> | null }): Product {
  const m = r.meta ?? {}
  const normal = Number(r.amount) || 0
  const listOld = Number(m.old_price) > normal ? Number(m.old_price) : null
  const promo = activePromo(m, normal)
  return {
    id: r.id,
    slug: String(m.slug || r.id),
    title: r.title,
    titleMs: String(m.title_ms || '') || r.title,
    kind: (KINDS as readonly string[]).includes(m.kind) ? m.kind : 'ebook',
    price: promo ? promo.price : normal,
    oldPrice: promo ? normal : listOld,
    normalPrice: normal,
    listOldPrice: listOld,
    promoPrice: promo ? promo.price : null,
    promoUntil: promo ? promo.until : null,
    short: String(m.short || ''),
    shortMs: String(m.short_ms || '') || String(m.short || ''),
    body: String(m.body || ''),
    bodyMs: String(m.body_ms || '') || String(m.body || ''),
    bullets: lines(m.bullets),
    bulletsMs: lines(m.bullets_ms).length ? lines(m.bullets_ms) : lines(m.bullets),
    coverUrl: coverUrl(!promo && m.cover_after_path ? m.cover_after_path : m.cover_path),
    gallery: (Array.isArray(m.gallery) ? m.gallery : []).map(coverUrl).filter((u: string | null): u is string => !!u).slice(0, 12),
    hasFile: typeof m.file_path === 'string' && !!m.file_path,
    fileName: typeof m.file_name === 'string' ? m.file_name : null,
    live: r.status === 'live',
    featured: m.featured === true,
    sample: m.sample === true,
    samplePath: typeof m.sample_pdf === 'string' && /^samples\/[a-z0-9-]+\.pdf$/.test(m.sample_pdf) ? m.sample_pdf : null,
    sort: Number(m.sort) || 0,
    bundleSave: Number(m.bundle_save) > 0 ? Number(m.bundle_save) : 0,
    upsell: typeof m.upsell === 'string' && /^[a-z0-9-]{1,80}$/.test(m.upsell) ? m.upsell : null,
  }
}

const bySort = (a: Product, b: Product) => Number(b.featured) - Number(a.featured) || a.sort - b.sort || b.id - a.id

/** Every product (live and draft). The dashboard uses this. */
export async function allProducts(): Promise<Product[]> {
  if (!supabaseConfigured) return []
  const { data, error } = await supabase.from('records').select('id, title, status, amount, meta').eq('category', 'shop_product')
  if (error) console.warn('[SHOP] could not read products:', error.message)
  return (data ?? []).map(toProduct).sort(bySort)
}

/** Products on sale, for the public shop. */
export async function liveProducts(): Promise<Product[]> {
  return (await allProducts()).filter(p => p.live)
}

export async function productBySlug(slug: string): Promise<Product | null> {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null
  // SHOP_SHOW_DRAFTS=1 (local preview only, never on Vercel) also opens draft products.
  const list = process.env.SHOP_SHOW_DRAFTS === '1' ? await allProducts() : await liveProducts()
  return list.find(p => p.slug === slug) ?? null
}

// ------------------------------------------------------------
// Settings
// ------------------------------------------------------------
export const toyyibReady = () => !!process.env.TOYYIBPAY_SECRET_KEY?.trim() && !!process.env.TOYYIBPAY_CATEGORY_CODE?.trim()
/** True when at least one payment gateway (ToyyibPay or CHIP, lib/chip.ts) has its keys. */
export const payReady = () => toyyibReady() || chipReady()
const tpBase = () => (process.env.TOYYIBPAY_SANDBOX?.trim() === '1' ? 'https://dev.toyyibpay.com' : 'https://toyyibpay.com')

/** The shop's public address, for links in emails and ToyyibPay's return/callback. */
export function shopBase(reqUrl?: string): string {
  const env = process.env.SHOP_URL?.trim().replace(/\/+$/, '')
  if (env && /^https?:\/\//.test(env)) return env
  if (reqUrl) {
    const u = new URL(reqUrl)
    return u.origin + (u.hostname.startsWith('shop.') ? '' : '/shop')
  }
  return 'https://shop.highendpoint.com'
}
/** The API lives at /api/shop on every host. */
export const apiBase = (base: string) => base.replace(/\/shop$/, '')

// ------------------------------------------------------------
// The shop's own row in Websites & Sales Feed (made once, on first use).
// ------------------------------------------------------------
export async function shopSiteId(): Promise<number | null> {
  const { data } = await supabase.from('records').select('id').eq('category', 'website').eq('meta->>shop_internal', 'true').order('id').limit(1)
  if (data?.[0]) return data[0].id
  const { data: made, error } = await supabase.from('records').insert({
    category: 'website', title: SHOP_SITE_TITLE, status: 'live', amount: 0,
    notes: 'The built-in digital products shop. Sales, enquiries and visitors arrive here by themselves (no key needed).',
    meta: { business: 'digital', kind: 'shop', url: 'https://shop.highendpoint.com', shop_internal: true },
  }).select('id').single()
  if (error) {
    console.error('[SHOP] could not create the shop website row:', error.message)
    return null
  }
  return made.id
}

// ------------------------------------------------------------
// Orders
// ------------------------------------------------------------
export type Order = {
  id: number
  ref: string
  product: string
  productId: number
  amount: number
  status: 'pending' | 'paid' | 'failed'
  email: string
  name: string
  phone: string
  lang: Lang
  billCode: string | null
  chipId: string | null
  paidAt: string | null
  downloads: number
  created: string
}

const toOrder = (r: any): Order => ({
  id: r.id,
  ref: String(r.meta?.ref ?? ''),
  product: r.title,
  productId: Number(r.meta?.product_id) || 0,
  amount: Number(r.amount) || 0,
  status: r.status,
  email: String(r.meta?.email ?? ''),
  name: String(r.meta?.customer ?? ''),
  phone: String(r.meta?.phone ?? ''),
  lang: r.meta?.lang === 'ms' ? 'ms' : 'en',
  billCode: r.meta?.bill_code ?? null,
  chipId: r.meta?.chip_id ?? null,
  paidAt: r.meta?.paid_at ?? null,
  downloads: Number(r.meta?.downloads) || 0,
  created: r.created_at,
})

export const isRef = (s: unknown): s is string => typeof s === 'string' && /^HEP[A-Z0-9]{10}$/.test(s)

export async function orderByRef(ref: string): Promise<(Order & { meta: Record<string, any> }) | null> {
  if (!isRef(ref)) return null
  const { data } = await supabase.from('records').select('id, title, status, amount, meta, created_at').eq('category', 'shop_order').eq('meta->>ref', ref).limit(1)
  const r = data?.[0]
  return r ? { ...toOrder(r), meta: r.meta ?? {} } : null
}

export async function recentOrders(limit = 30): Promise<Order[]> {
  if (!supabaseConfigured) return []
  const { data } = await supabase.from('records').select('id, title, status, amount, meta, created_at').eq('category', 'shop_order').order('id', { ascending: false }).limit(limit)
  return (data ?? []).map(toOrder)
}

const REF_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const newRef = () => 'HEP' + Array.from(randomBytes(10), b => REF_CHARS[b % REF_CHARS.length]).join('')

/** The secret download token for an order (worked out again each time, never stored). */
export function downloadToken(ref: string): string {
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim() || 'no-key'
  return createHmac('sha256', key).update('hep-shop-download:' + ref).digest('base64url').slice(0, 32)
}
export function tokenOk(ref: string, token: unknown): boolean {
  if (typeof token !== 'string' || token.length !== 32) return false
  const a = Buffer.from(downloadToken(ref)), b = Buffer.from(token)
  return a.length === b.length && timingSafeEqual(a, b)
}
export const downloadUrl = (base: string, ref: string) => `${apiBase(base)}/api/shop/file?o=${ref}&t=${downloadToken(ref)}`

// ------------------------------------------------------------
// ToyyibPay
// ------------------------------------------------------------
/** ToyyibPay only takes letters, numbers, spaces and underscores in names. */
const tpText = (s: string, max: number) => s.replace(/[^A-Za-z0-9 _]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) || 'HEP order'

export async function createBill(o: { ref: string; product: string; amount: number; name: string; email: string; phone: string; base: string }): Promise<string | null> {
  // Offer DuitNow QR too (fee on the seller, like FPX). If the account has no
  // DuitNow QR yet, ToyyibPay refuses the bill, so try again without it.
  const first = await requestBill(o, true)
  if (first.code) return first.code
  if (/duitnow/i.test(first.error)) {
    const second = await requestBill(o, false)
    if (second.code) return second.code
    console.error('[SHOP] ToyyibPay createBill failed:', second.error)
    return null
  }
  console.error('[SHOP] ToyyibPay createBill failed:', first.error)
  return null
}

async function requestBill(
  o: { ref: string; product: string; amount: number; name: string; email: string; phone: string; base: string },
  duitNowQR: boolean,
): Promise<{ code: string | null; error: string }> {
  const body = new URLSearchParams({
    userSecretKey: process.env.TOYYIBPAY_SECRET_KEY!.trim(),
    categoryCode: process.env.TOYYIBPAY_CATEGORY_CODE!.trim(),
    billName: tpText(o.product, 30),
    billDescription: tpText(o.product + ' digital download', 100),
    billPriceSetting: '1',
    billPayorInfo: '1',
    billAmount: String(Math.round(o.amount * 100)),
    billReturnUrl: `${o.base}/thanks`,
    billCallbackUrl: `${apiBase(o.base)}/api/shop/callback`,
    billExternalReferenceNo: o.ref,
    billTo: o.name.slice(0, 100),
    billEmail: o.email,
    billPhone: o.phone.replace(/[^0-9+]/g, '').slice(0, 20),
    billSplitPayment: '0',
    billSplitPaymentArgs: '',
    billPaymentChannel: '2',
    billChargeToCustomer: '',
    billExpiryDays: '3',
  })
  if (duitNowQR) {
    body.set('enableDuitNowQR', '1')
    body.set('chargeDuitNowQR', '0') // 0 = fee on the bill owner (HEP)
  }
  try {
    const res = await fetch(`${tpBase()}/index.php/api/createBill`, { method: 'POST', body, signal: AbortSignal.timeout(12000) })
    // ToyyibPay answers HTTP 200 even on failure; errors come back as plain text
    // such as [KEY-DID-NOT-EXIST] or [CATEGORY-NOT-MATCH], so read text first.
    const text = await res.text().catch(() => '')
    let json: unknown = null
    try { json = JSON.parse(text) } catch { /* plain-text error */ }
    const code = Array.isArray(json) ? (json[0] as { BillCode?: unknown })?.BillCode : null
    if (typeof code === 'string' && /^[A-Za-z0-9]{4,20}$/.test(code)) return { code, error: '' }
    return { code: null, error: `${res.status} ${text.slice(0, 200)}` }
  } catch (e) {
    return { code: null, error: e instanceof Error ? e.message : String(e) }
  }
}
export const payUrl = (billCode: string) => `${tpBase()}/${billCode}`

/**
 * Ask ToyyibPay itself whether a bill was paid (never trust the browser or the
 * callback alone). Returns 'paid' only when a successful payment for the right
 * amount and our own reference is found.
 */
export async function billStatus(billCode: string, ref: string, amount: number): Promise<'paid' | 'failed' | 'pending' | 'unknown'> {
  if (!/^[A-Za-z0-9]{4,20}$/.test(billCode)) return 'unknown'
  try {
    const res = await fetch(`${tpBase()}/index.php/api/getBillTransactions`, {
      method: 'POST', body: new URLSearchParams({ billCode }), signal: AbortSignal.timeout(10000),
    })
    const list = await res.json().catch(() => null)
    if (!Array.isArray(list) || !list.length) return 'pending'
    const ours = list.filter((t: any) => !t.billExternalReferenceNo || t.billExternalReferenceNo === ref)
    const paid = ours.find((t: any) => String(t.billpaymentStatus) === '1' && Math.abs(Number(t.billpaymentAmount) - amount) < 0.01)
    if (paid) return 'paid'
    if (ours.some((t: any) => String(t.billpaymentStatus) === '2' || String(t.billpaymentStatus) === '4')) return 'pending'
    if (ours.some((t: any) => String(t.billpaymentStatus) === '3')) return 'failed'
    return 'pending'
  } catch {
    return 'unknown'
  }
}

/** Check a pending order with its gateway (ToyyibPay or CHIP) and, if it was paid, deliver it. */
export async function settleOrder(ref: string, base: string): Promise<Order['status'] | null> {
  const o = await orderByRef(ref)
  if (!o) return null
  if (o.status === 'paid' || (!o.billCode && !o.chipId)) return o.status
  const st = o.chipId ? await purchaseStatus(o.chipId, o.ref, o.amount) : await billStatus(o.billCode!, o.ref, o.amount)
  if (st === 'paid') {
    await fulfilOrder(o.id, base)
    return 'paid'
  }
  if (st === 'failed' && o.status === 'pending') {
    await supabase.from('records').update({ status: 'failed' }).eq('id', o.id).eq('status', 'pending')
    return 'failed'
  }
  return o.status
}

// ------------------------------------------------------------
// Delivering a paid order (safe to call twice: only the first call does anything).
// ------------------------------------------------------------
export async function fulfilOrder(orderId: number, base: string): Promise<boolean> {
  const { data: row } = await supabase.from('records').select('id, title, status, amount, meta').eq('id', orderId).eq('category', 'shop_order').maybeSingle()
  if (!row || row.status === 'paid') return false
  const meta = { ...(row.meta ?? {}), paid_at: new Date().toISOString() }
  // Claim it: only one caller can move it to 'paid'.
  const { data: claimed } = await supabase.from('records').update({ status: 'paid', meta })
    .eq('id', orderId).eq('category', 'shop_order').in('status', ['pending', 'failed']).select('id')
  if (!claimed?.length) return false

  const o = toOrder({ ...row, status: 'paid', meta, created_at: '' })
  const siteId = await shopSiteId()
  const day = new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10)

  if (o.amount > 0) {
    const { error } = await supabase.from('records').insert({
      category: 'cash_in', title: `${SHOP_SITE_TITLE}: ${o.product}`.slice(0, 300), amount: o.amount, status: 'paid', due_date: day,
      meta: { customer: o.name || undefined, email: o.email || undefined, business: 'digital', website_id: siteId ?? undefined, order_id: o.ref, product: o.product, source: 'website', shop_order_id: o.id },
    })
    if (error && (error as { code?: string }).code !== '23505') console.error('[SHOP] could not save the Cash In row:', error.message)
  } else {
    // A free download is a warm lead: put the person in the Pipeline.
    await supabase.from('records').insert({
      category: 'lead', title: o.name || o.email, status: 'new', amount: 0, notes: `Downloaded the free "${o.product}" from the shop.`,
      meta: { source: `Website: ${SHOP_SITE_TITLE}`, email: o.email, phone: o.phone || undefined, interest: o.product, business: 'digital', website_id: siteId ?? undefined, marketing_ok: meta.marketing_ok === true || undefined },
    })
  }

  const owner = process.env.OWNER_CHAT_ID?.trim()
  if (owner) {
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    const txt = o.amount > 0
      ? `💰 New shop sale: ${esc(o.product)} RM ${o.amount.toFixed(2)}${o.name ? ` (${esc(o.name)})` : ''}`
      : `🎁 Free download: ${esc(o.product)}${o.name ? ` (${esc(o.name)})` : ''}`
    await sendMessage(owner, txt).catch(() => undefined)
  }

  if (isEmail(o.email)) {
    const mail = receiptEmail(o, downloadUrl(base, o.ref))
    await sendEmail(o.email, mail.subject, mail.html, mail.text, { replyTo: SHOP_REPLY_TO }).catch(() => undefined)
  }
  return true
}

/** The "free sample pages" email: a link the person can open again later. */
export function sampleEmail(o: { name: string; product: string; lang: Lang; link: string; productUrl: string }) {
  const ms = o.lang === 'ms'
  const hello = o.name ? (ms ? `Hai ${o.name},` : `Hi ${o.name},`) : (ms ? 'Hai,' : 'Hello,')
  const subject = ms ? `Contoh percuma anda: ${o.product}` : `Your free sample: ${o.product}`
  const lead = ms
    ? 'Ini halaman contoh percuma anda. Cetak dan cuba dengan murid atau anak anda.'
    : 'Here are your free sample pages. Print them and try them with your pupils or children.'
  const more = ms ? 'Suka? Dapatkan pakej penuh di sini:' : 'Like them? Get the full pack here:'
  const btn = ms ? 'Muat turun contoh' : 'Download the sample'
  const btn2 = ms ? 'Lihat pakej penuh' : 'See the full pack'
  const html = `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#0E0F12;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0E0F12;padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#17181C;border-radius:16px;overflow:hidden;border:1px solid #2A2B30">
<tr><td style="padding:20px 26px;border-bottom:1px solid #2A2B30;color:#E3C46B;font-size:16px;font-weight:800;letter-spacing:.12em">HIGH END POINT</td></tr>
<tr><td style="padding:26px">
<p style="margin:0 0 12px;color:#F4F1EA;font-size:15px">${escHtml(hello)}</p>
<p style="margin:0 0 8px;color:#C9C5BB;font-size:15px;line-height:1.55">${escHtml(lead)}</p>
<p style="margin:0 0 20px;color:#F4F1EA;font-size:15px;font-weight:600">${escHtml(o.product)}</p>
<p style="margin:0 0 26px;text-align:center"><a href="${escHtml(o.link)}" style="display:inline-block;background:#E3C46B;color:#17181C;text-decoration:none;font-weight:800;font-size:15px;padding:13px 28px;border-radius:999px">${btn}</a></p>
<p style="margin:0 0 10px;color:#C9C5BB;font-size:14px;text-align:center">${escHtml(more)}</p>
<p style="margin:0;text-align:center"><a href="${escHtml(o.productUrl)}" style="color:#E3C46B;font-weight:700;font-size:14px">${btn2} →</a></p>
</td></tr>
<tr><td style="padding:14px 26px;color:#6E6B64;font-size:11px;border-top:3px solid #A50016">High End Point · shop.highendpoint.com</td></tr>
</table></td></tr></table></body></html>`
  const text = [hello, '', lead, '', o.product, '', `${btn}: ${o.link}`, '', `${more} ${o.productUrl}`, '', 'High End Point'].join('\n')
  return { subject, html, text }
}

export function receiptEmail(o: Pick<Order, 'name' | 'product' | 'amount' | 'ref' | 'lang'>, link: string) {
  const ms = o.lang === 'ms'
  const hello = o.name ? (ms ? `Hai ${o.name},` : `Hi ${o.name},`) : (ms ? 'Hai,' : 'Hello,')
  const subject = ms ? `Muat turun anda: ${o.product}` : `Your download: ${o.product}`
  const lead = ms
    ? 'Terima kasih atas pembelian anda. Fail anda sedia untuk dimuat turun.'
    : 'Thank you for your purchase. Your file is ready to download.'
  const note = ms
    ? `Pautan ini sah selama ${DOWNLOAD_DAYS} hari. Simpan e-mel ini.`
    : `This link works for ${DOWNLOAD_DAYS} days. Keep this email safe.`
  const btn = ms ? 'Muat turun sekarang' : 'Download now'
  const price = o.amount > 0 ? `RM ${o.amount.toFixed(2)}` : (ms ? 'Percuma' : 'Free')
  const html = `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#0E0F12;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0E0F12;padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#17181C;border-radius:16px;overflow:hidden;border:1px solid #2A2B30">
<tr><td style="padding:20px 26px;border-bottom:1px solid #2A2B30;color:#E3C46B;font-size:16px;font-weight:800;letter-spacing:.12em">HIGH END POINT</td></tr>
<tr><td style="padding:26px">
<p style="margin:0 0 12px;color:#F4F1EA;font-size:15px">${escHtml(hello)}</p>
<p style="margin:0 0 20px;color:#C9C5BB;font-size:15px;line-height:1.55">${escHtml(lead)}</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-top:1px solid #2A2B30;border-bottom:1px solid #2A2B30;margin-bottom:22px">
<tr><td style="padding:10px 0;color:#8D8A83;font-size:13px">${ms ? 'Produk' : 'Product'}</td><td style="padding:10px 0;color:#F4F1EA;font-size:15px;font-weight:600;text-align:right">${escHtml(o.product)}</td></tr>
<tr><td style="padding:10px 0;color:#8D8A83;font-size:13px">${ms ? 'Jumlah' : 'Total'}</td><td style="padding:10px 0;color:#F4F1EA;font-size:15px;font-weight:600;text-align:right">${price}</td></tr>
<tr><td style="padding:10px 0;color:#8D8A83;font-size:13px">${ms ? 'No. pesanan' : 'Order no.'}</td><td style="padding:10px 0;color:#F4F1EA;font-size:13px;text-align:right">${escHtml(o.ref)}</td></tr>
</table>
<p style="margin:0 0 22px;text-align:center"><a href="${escHtml(link)}" style="display:inline-block;background:#E3C46B;color:#17181C;text-decoration:none;font-weight:800;font-size:15px;padding:13px 28px;border-radius:999px">${btn}</a></p>
<p style="margin:0;color:#8D8A83;font-size:13px;line-height:1.5;text-align:center">${escHtml(note)}</p>
</td></tr>
<tr><td style="padding:14px 26px;color:#6E6B64;font-size:11px;border-top:3px solid #A50016">High End Point · shop.highendpoint.com</td></tr>
</table></td></tr></table></body></html>`
  const text = [hello, '', lead, '', `${ms ? 'Produk' : 'Product'}: ${o.product}`, `${ms ? 'Jumlah' : 'Total'}: ${price}`, `${ms ? 'No. pesanan' : 'Order no.'}: ${o.ref}`, '', `${btn}: ${link}`, '', note, '', 'High End Point'].join('\n')
  return { subject, html, text }
}

// ------------------------------------------------------------
// Small in-memory speed bump per IP (per server instance).
// ------------------------------------------------------------
const hits = new Map<string, { start: number; n: number }>()
export function limited(bucket: string, max: number): boolean {
  const now = Date.now()
  if (hits.size > 5000) for (const [k, v] of hits) if (now - v.start > 60_000) hits.delete(k)
  const h = hits.get(bucket)
  if (!h || now - h.start > 60_000) { hits.set(bucket, { start: now, n: 1 }); return false }
  return ++h.n > max
}
export const ipOf = (req: Request) => (req.headers.get('x-forwarded-for') || '').split(',')[0].trim().slice(0, 64) || req.headers.get('x-real-ip') || 'unknown'
