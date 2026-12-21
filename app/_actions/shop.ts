'use server'

import { randomBytes } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { supabase } from '@/lib/supabase'
import { assertTab, Forbidden } from '@/lib/auth'
import { isEmail, sendEmail } from '@/lib/email'
import { COVERS_BUCKET, downloadUrl, FILES_BUCKET, KINDS, orderByRef, receiptEmail, shopBase, SHOP_REPLY_TO } from '@/lib/shop'

// The dashboard's "Online Shop" page: add / edit / remove products, upload their
// cover and file, and re-send a buyer's download email.

type Res = { ok: boolean; message: string }

async function guard(): Promise<Res | null> {
  try {
    await assertTab('online-shop', 'edit')
    return null
  } catch (e) {
    if (e instanceof Forbidden) return { ok: false, message: "You don't have edit rights on the Online Shop." }
    throw e
  }
}

const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'product'
const clip = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max)
const safePath = (v: unknown, prefix: string) => (typeof v === 'string' && v.startsWith(prefix + '/') && /^[a-z0-9/_.-]{3,200}$/i.test(v) && !v.includes('..') ? v : null)

export type ProductInput = {
  id?: number
  title: string
  titleMs: string
  kind: string
  price: number
  oldPrice: number | null
  short: string
  shortMs: string
  body: string
  bodyMs: string
  bullets: string
  bulletsMs: string
  live: boolean
  featured: boolean
  /** A new upload's path; leave out to keep the current one. */
  coverPath?: string
  filePath?: string
  fileName?: string | null
}

export async function saveProduct(input: ProductInput): Promise<Res> {
  const g = await guard()
  if (g) return g
  const title = clip(input.title, 120)
  if (!title) return { ok: false, message: 'Give the product a name.' }
  const price = Math.round(Number(input.price) * 100) / 100
  if (!Number.isFinite(price) || price < 0 || price > 100000) return { ok: false, message: 'Price must be between RM 0 and RM 100,000.' }
  const old = input.oldPrice == null || input.oldPrice === ('' as unknown) ? null : Math.round(Number(input.oldPrice) * 100) / 100
  const kind = (KINDS as readonly string[]).includes(input.kind) ? input.kind : 'ebook'

  let existing: Record<string, any> = {}
  if (input.id) {
    const { data } = await supabase.from('records').select('meta').eq('id', input.id).eq('category', 'shop_product').maybeSingle()
    if (!data) return { ok: false, message: 'That product no longer exists.' }
    existing = data.meta ?? {}
  }

  // A web address that is unique among products.
  let slug = existing.slug || slugify(title)
  if (!input.id) {
    const { data: same } = await supabase.from('records').select('id').eq('category', 'shop_product').eq('meta->>slug', slug).limit(1)
    if (same?.length) slug = `${slug}-${randomBytes(2).toString('hex')}`
  }

  const cover: string | null = safePath(input.coverPath, 'covers') ?? existing.cover_path ?? null
  const file: string | null = safePath(input.filePath, 'files') ?? existing.file_path ?? null
  if (input.live && !file) return { ok: false, message: 'Upload the product file before putting it on sale (or save it as a draft).' }

  const meta = {
    ...existing,
    slug,
    business: 'digital',
    kind,
    title_ms: clip(input.titleMs, 120) || undefined,
    old_price: old && old > price ? old : undefined,
    short: clip(input.short, 240),
    short_ms: clip(input.shortMs, 240) || undefined,
    body: clip(input.body, 6000),
    body_ms: clip(input.bodyMs, 6000) || undefined,
    bullets: clip(input.bullets, 2000),
    bullets_ms: clip(input.bulletsMs, 2000) || undefined,
    featured: !!input.featured,
    cover_path: cover ?? undefined,
    file_path: file ?? undefined,
    file_name: file ? clip((input.filePath ? input.fileName : null) ?? existing.file_name ?? file.split('/').pop(), 150) : undefined,
    sample: input.id ? existing.sample : undefined,
  }
  const row = { title, amount: price, status: input.live ? 'live' : 'draft', meta: JSON.parse(JSON.stringify(meta)) }
  const { error } = input.id
    ? await supabase.from('records').update(row).eq('id', input.id).eq('category', 'shop_product')
    : await supabase.from('records').insert({ ...row, category: 'shop_product' })
  if (error) return { ok: false, message: 'Could not save. Try again.' }

  // Replaced files: tidy the old ones away.
  const old_cover = existing.cover_path, old_file = existing.file_path
  if (old_cover && old_cover !== cover) await supabase.storage.from(COVERS_BUCKET).remove([old_cover])
  if (old_file && old_file !== file) await supabase.storage.from(FILES_BUCKET).remove([old_file])

  revalidatePath('/online-shop')
  revalidatePath('/shop', 'layout')
  return { ok: true, message: input.id ? 'Product saved.' : 'Product added.' }
}

export async function deleteProduct(id: number): Promise<Res> {
  const g = await guard()
  if (g) return g
  const { data } = await supabase.from('records').select('meta').eq('id', id).eq('category', 'shop_product').maybeSingle()
  if (!data) return { ok: false, message: 'That product is already gone.' }
  // Past buyers keep their downloads: only remove the file if nobody has bought it.
  const { count } = await supabase.from('records').select('id', { count: 'exact', head: true }).eq('category', 'shop_order').eq('meta->>product_id', String(id)).eq('status', 'paid')
  if ((count ?? 0) > 0) {
    await supabase.from('records').update({ status: 'draft' }).eq('id', id)
    revalidatePath('/online-shop')
    revalidatePath('/shop', 'layout')
    return { ok: true, message: 'People have bought this, so it was taken off sale (hidden) instead, so their downloads keep working.' }
  }
  const { error } = await supabase.from('records').delete().eq('id', id).eq('category', 'shop_product')
  if (error) return { ok: false, message: 'Could not delete. Try again.' }
  if (data.meta?.cover_path) await supabase.storage.from(COVERS_BUCKET).remove([data.meta.cover_path])
  if (data.meta?.file_path) await supabase.storage.from(FILES_BUCKET).remove([data.meta.file_path])
  revalidatePath('/online-shop')
  revalidatePath('/shop', 'layout')
  return { ok: true, message: 'Product deleted.' }
}

const COVER_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
const FILE_EXT = /\.(pdf|zip|xlsx|xls|docx|doc|pptx|csv|epub|mp3|mp4|png|jpg|jpeg)$/i

/**
 * A one-time upload link straight to Supabase Storage (so big files never pass
 * through the website's 4.5 MB limit). kind 'cover' → public bucket, 'file' → private.
 */
export async function uploadSlot(kind: 'cover' | 'file', name: string, type: string, size: number):
  Promise<{ ok: true; url: string; path: string } | { ok: false; message: string }> {
  const g = await guard()
  if (g) return { ok: false, message: g.message }
  let path: string
  if (kind === 'cover') {
    const ext = COVER_TYPES[type]
    if (!ext) return { ok: false, message: 'Covers must be JPG, PNG or WEBP images.' }
    if (size > 5 * 1024 * 1024) return { ok: false, message: 'Cover images can be up to 5 MB.' }
    path = `covers/${Date.now()}-${randomBytes(4).toString('hex')}.${ext}`
  } else {
    const m = FILE_EXT.exec(name)
    if (!m) return { ok: false, message: 'Files can be PDF, ZIP, Excel, Word, PowerPoint, CSV, EPUB, MP3, MP4 or images.' }
    if (size > 50 * 1024 * 1024) return { ok: false, message: 'Files can be up to 50 MB.' }
    path = `files/${Date.now()}-${randomBytes(6).toString('hex')}.${m[1].toLowerCase()}`
  }
  const bucket = kind === 'cover' ? COVERS_BUCKET : FILES_BUCKET
  const { data, error } = await supabase.storage.from(bucket).createSignedUploadUrl(path)
  if (error || !data?.signedUrl) return { ok: false, message: 'Could not prepare the upload. Try again.' }
  return { ok: true, url: data.signedUrl, path }
}

/** Send the buyer their download email again (e.g. they lost it). */
export async function resendDownload(ref: string): Promise<Res> {
  const g = await guard()
  if (g) return g
  const o = await orderByRef(ref)
  if (!o || o.status !== 'paid') return { ok: false, message: 'Only paid orders can be re-sent.' }
  if (!isEmail(o.email)) return { ok: false, message: 'This order has no valid email.' }
  const base = shopBase()
  const fresh = { ...o.meta, paid_at: new Date().toISOString(), downloads: 0 }
  await supabase.from('records').update({ meta: fresh }).eq('id', o.id)
  const mail = receiptEmail(o, downloadUrl(base, o.ref))
  const r = await sendEmail(o.email, mail.subject, mail.html, mail.text, { replyTo: SHOP_REPLY_TO })
  return r.ok ? { ok: true, message: `Download link sent again to ${o.email} (good for another 30 days).` } : { ok: false, message: r.skipped ? 'Email is not set up.' : 'Could not send the email. Try again.' }
}
