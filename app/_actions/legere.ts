'use server'

import { randomBytes } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { supabase } from '@/lib/supabase'
import { assertTab, Forbidden } from '@/lib/auth'
import { COVERS_BUCKET, coverUrl } from '@/lib/shop'
import { COLOURS, KINDS, ORDER_STATUSES, lineParts, stockKey } from '@/lib/legere'
import { sendRestockEmails } from '@/lib/legere-restock'
import { sendLwLaunchCodes } from '@/lib/legere-codes'
import { reviewEmail } from '@/lib/legere-reviews'
import { fulfilLw, payableByRef, shippedEmail } from '@/lib/legere-orders'

// The dashboard's "Légère Wear" page: products and stock, orders (pack → ship →
// delivered, with the tracking email), and studio bookings.

type Res = { ok: boolean; message: string }
const PAGE = '/legere-wear'

async function guard(): Promise<Res | null> {
  try { await assertTab('legere', 'edit'); return null } catch (e) {
    if (e instanceof Forbidden) return { ok: false, message: "You don't have edit rights on Légère Wear." }
    throw e
  }
}
const clip = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max)
const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'product'
const SHAPES = ['set', 'bra', 'leggings', 'mat', 'bottle', 'tote', 'gift']
const COVER_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }

export type LwProductInput = {
  id?: number
  name: { en: string; ms: string; id: string }
  desc: { en: string; ms: string; id: string }
  kind: string
  shape: string
  colours: string[]
  sizes: string
  myr: number
  live: boolean
  comingSoon: boolean
  featured: boolean
  sample?: boolean
  stock: { id: Record<string, number>; my: Record<string, number> }
  /** A new photo's storage path; '' removes the photo; leave out to keep it. */
  imagePath?: string
}

const cleanStock = (s: Record<string, unknown> | undefined, keys: Set<string>) => {
  const out: Record<string, number> = {}
  for (const [k, v] of Object.entries(s || {})) {
    const n = Math.floor(Number(v))
    if (keys.has(k) && Number.isFinite(n) && n > 0) out[k] = Math.min(n, 99999)
  }
  return out
}

export async function saveLwProduct(input: LwProductInput): Promise<Res> {
  const g = await guard()
  if (g) return g
  const en = clip(input.name?.en, 80)
  if (!en) return { ok: false, message: 'Give the product an English name.' }
  const myr = Math.round(Number(input.myr) * 100) / 100
  if (!(myr >= 1 && myr <= 100_000)) return { ok: false, message: 'Malaysian price must be at least RM 1.' }
  const colours = (input.colours || []).filter(c => COLOURS[c]).slice(0, 8)
  if (!colours.length) return { ok: false, message: 'Pick at least one colour.' }
  const sizes = [...new Set(String(input.sizes || '').split(/[,\s]+/).map(s => clip(s, 6).toUpperCase()).filter(Boolean))].slice(0, 10)
  const keys = new Set(colours.flatMap(c => (sizes.length ? sizes : ['']).map(s => stockKey(c, s))))

  let existing: Record<string, any> = {}
  if (input.id) {
    const { data } = await supabase.from('records').select('meta').eq('id', input.id).eq('category', 'lw_product').single()
    if (!data) return { ok: false, message: 'That product no longer exists.' }
    existing = data.meta || {}
  }
  let image: string | undefined = existing.image
  if (input.imagePath === '') image = undefined
  else if (typeof input.imagePath === 'string') {
    if (!/^legere\/[a-z0-9._-]{5,80}$/i.test(input.imagePath)) return { ok: false, message: 'Bad photo upload. Try again.' }
    image = coverUrl(input.imagePath) || undefined
  }
  const name = { en, ms: clip(input.name.ms, 80) || en, id: clip(input.name.id, 80) || en }
  const desc = { en: clip(input.desc?.en, 600), ms: clip(input.desc?.ms, 600), id: clip(input.desc?.id, 600) }
  const meta = {
    ...existing,
    slug: existing.slug || slugify(en) + '-' + randomBytes(2).toString('hex'),
    name, desc,
    kind: (KINDS as readonly string[]).includes(input.kind) ? input.kind : 'accessory',
    shape: SHAPES.includes(input.shape) ? input.shape : 'tote',
    colours, sizes, myr, image,
    coming_soon: !!input.comingSoon, featured: !!input.featured, sample: !!input.sample, business: 'store',
    // A gift set keeps no stock of its own: it uses its items' stock.
    stock: existing.bundle || existing.mix ? { id: {}, my: {} } : { id: cleanStock(input.stock?.id, keys), my: cleanStock(input.stock?.my, keys) },
  }
  const fields = { title: en, status: input.live ? 'live' : 'hidden', amount: myr, meta }
  const { error } = input.id
    ? await supabase.from('records').update(fields).eq('id', input.id).eq('category', 'lw_product')
    : await supabase.from('records').insert({ category: 'lw_product', ...fields })
  if (error) return { ok: false, message: 'Could not save. Try again.' }
  revalidatePath(PAGE)
  // Stock may be back: email everyone who asked to be told (never blocks the save).
  const told = await sendRestockEmails().catch(e => { console.error('[LEGERE] restock emails:', e); return 0 })
  return { ok: true, message: `Saved “${en}”.${told ? ` ${told} back-in-stock email${told === 1 ? '' : 's'} sent.` : ''}` }
}

export async function deleteLwProduct(id: number): Promise<Res> {
  const g = await guard()
  if (g) return g
  const { error } = await supabase.from('records').delete().eq('id', id).eq('category', 'lw_product')
  if (error) return { ok: false, message: 'Could not remove it.' }
  revalidatePath(PAGE)
  return { ok: true, message: 'Removed.' }
}

/** A one-time upload link for a product photo (JPG/PNG/WEBP, up to 5 MB). */
export async function lwPhotoSlot(type: string, size: number): Promise<{ ok: true; url: string; path: string } | { ok: false; message: string }> {
  const g = await guard()
  if (g) return { ok: false, message: g.message }
  const ext = COVER_TYPES[type]
  if (!ext) return { ok: false, message: 'Photos must be JPG, PNG or WEBP.' }
  if (size > 5 * 1024 * 1024) return { ok: false, message: 'Photos can be up to 5 MB.' }
  const path = `legere/${Date.now()}-${randomBytes(4).toString('hex')}.${ext}`
  const { data, error } = await supabase.storage.from(COVERS_BUCKET).createSignedUploadUrl(path)
  if (error || !data?.signedUrl) return { ok: false, message: 'Could not prepare the upload. Try again.' }
  return { ok: true, url: data.signedUrl, path }
}

/** Move an order along: packed → shipped (with tracking, emails the buyer) → delivered; or cancel. */
export async function setLwOrder(id: number, status: string, ship?: { tracking: string; courier: string; url: string }): Promise<Res> {
  const g = await guard()
  if (g) return g
  if (!(ORDER_STATUSES as readonly string[]).includes(status)) return { ok: false, message: 'Unknown status.' }
  const { data: r } = await supabase.from('records').select('id,category,title,status,amount,notes,meta').eq('id', id).eq('category', 'lw_order').single()
  if (!r) return { ok: false, message: 'That order no longer exists.' }
  const m = { ...(r.meta || {}) }
  const sold = ['paid', 'packed', 'shipped', 'delivered']
  if (['packed', 'shipped', 'delivered'].includes(status) && !sold.includes(r.status)) return { ok: false, message: 'Only paid orders can be packed or shipped.' }
  if (status === 'shipped') {
    const tracking = clip(ship?.tracking, 60)
    if (!tracking) return { ok: false, message: 'Type the tracking number.' }
    const url = clip(ship?.url, 300)
    if (url && !/^https:\/\//.test(url)) return { ok: false, message: 'The tracking link must start with https://' }
    Object.assign(m, { tracking, courier: clip(ship?.courier, 40) || undefined, tracking_url: url || undefined, shipped_at: new Date().toISOString() })
  }
  if (status === 'delivered') m.delivered_at = new Date().toISOString()
  if (status === 'cancelled') {
    m.cancelled_at = new Date().toISOString()
    // A sold order going back: put its pieces back on the shelf it came from.
    if (sold.includes(r.status) && !m.restocked) {
      for (const l of m.lines || []) for (const { id: pid, key: k } of lineParts(l)) {
        const { data: p } = await supabase.from('records').select('meta').eq('id', pid).single()
        if (!p) continue
        const pm = p.meta || {}
        const side = m.side === 'id' ? 'id' : 'my'
        const stock = { id: { ...(pm.stock?.id || {}) }, my: { ...(pm.stock?.my || {}) } }
        stock[side][k] = (Number(stock[side][k]) || 0) + Number(l.qty || 0)
        await supabase.from('records').update({ meta: { ...pm, stock } }).eq('id', pid)
      }
      m.restocked = true
    }
  }
  const { error } = await supabase.from('records').update({ status, meta: m }).eq('id', id)
  if (error) return { ok: false, message: 'Could not save. Try again.' }
  let note = ''
  if (status === 'shipped') note = (await shippedEmail({ ...r, meta: m })) ? ' The buyer got the tracking email.' : ' (No email sent: check the buyer’s email or the email setup.)'
  if (status === 'cancelled' && sold.includes(r.status)) note = ` Stock was put back. Refund ${m.charge ? `RM ${Number(m.charge.amount).toFixed(2)} from the Malaysian Xendit` : 'the money from Xendit'} (Transactions → Refund).`
  if (status === 'cancelled' && sold.includes(r.status)) {
    const told = await sendRestockEmails().catch(() => 0)
    if (told) note += ` ${told} back-in-stock email${told === 1 ? '' : 's'} sent.`
  }
  // Delivered: ask the buyer for a review, once.
  if (status === 'delivered' && !m.review_asked) {
    if (await reviewEmail(m, r.title).catch(() => false)) {
      await supabase.from('records').update({ meta: { ...m, review_asked: new Date().toISOString() } }).eq('id', id)
      note += ' The buyer got the review email.'
    }
  }
  revalidatePath(PAGE)
  return { ok: true, message: `Order ${m.ref} → ${status}.${note}` }
}

/** Studio bookings: confirm one paid on WhatsApp, mark who came, or cancel. */
export async function setLwBooking(id: number, action: 'paid' | 'attended' | 'no_show' | 'cancelled'): Promise<Res> {
  const g = await guard()
  if (g) return g
  const { data: r } = await supabase.from('records').select('id,category,title,status,amount,notes,meta').eq('id', id).eq('category', 'lw_booking').single()
  if (!r) return { ok: false, message: 'That booking no longer exists.' }
  const m = { ...(r.meta || {}) }
  if (action === 'paid') {
    if (!['requested', 'pending'].includes(r.status)) return { ok: false, message: 'This booking is already paid or closed.' }
    // Paid outside the website (cash / transfer): run the same steps as an online payment.
    await supabase.from('records').update({ status: 'pending', meta: { ...m, paid_by: 'manual' } }).eq('id', id)
    await fulfilLw({ ...r, status: 'pending', meta: { ...m, paid_by: 'manual' } })
    const after = await payableByRef(m.ref)
    revalidatePath(PAGE)
    return after?.status === 'paid' ? { ok: true, message: 'Marked paid. It is in Cash In, and the customer got a receipt if they gave an email.' } : { ok: false, message: 'Could not mark it paid.' }
  }
  if (action === 'attended' || action === 'no_show') {
    if (r.status !== 'paid') return { ok: false, message: 'Mark it paid first.' }
    await supabase.from('records').update({ meta: { ...m, attendance: action } }).eq('id', id)
    revalidatePath(PAGE)
    return { ok: true, message: action === 'attended' ? 'Marked as came.' : 'Marked as did not come.' }
  }
  await supabase.from('records').update({ status: 'cancelled', meta: { ...m, cancelled_at: new Date().toISOString() } }).eq('id', id)
  revalidatePath(PAGE)
  return { ok: true, message: r.status === 'paid' ? 'Cancelled. The place is free again. Refund from Xendit if needed.' : 'Cancelled. The place is free again.' }
}

/** The launch email: each waitlist person gets their own 15% code. Sends a batch per click. */
export async function sendLwLaunchEmails(): Promise<Res> {
  const g = await guard(); if (g) return g
  const r = await sendLwLaunchCodes()
  if (r.error) return { ok: false, message: r.error }
  revalidatePath(PAGE)
  if (!r.sent && !r.left) return { ok: true, message: 'Everyone on the waitlist already has their launch email.' }
  return { ok: r.sent > 0, message: r.sent ? `Sent ${r.sent} launch email${r.sent === 1 ? '' : 's'}.${r.left ? ` ${r.left} still to send: press again.` : ' Everyone has theirs now.'}` : 'No emails went out. Check the email setup (Resend) and try again.' }
}

/** Reviews: approve (shows on the product page), hide, or delete for good (photos too). */
export async function setLwReview(id: number, action: 'approved' | 'hidden' | 'delete'): Promise<Res> {
  const g = await guard(); if (g) return g
  const { data: r } = await supabase.from('records').select('id,meta').eq('id', id).eq('category', 'lw_review').single()
  if (!r) return { ok: false, message: 'That review no longer exists.' }
  if (action === 'delete') {
    const photos = ((r.meta?.photos || []) as string[]).filter(p => p.startsWith('legere-reviews/'))
    if (photos.length) await supabase.storage.from(COVERS_BUCKET).remove(photos)
    const { error } = await supabase.from('records').delete().eq('id', id)
    if (error) return { ok: false, message: 'Could not delete. Try again.' }
  } else {
    const { error } = await supabase.from('records').update({ status: action }).eq('id', id)
    if (error) return { ok: false, message: 'Could not save. Try again.' }
  }
  revalidatePath(PAGE)
  revalidatePath('/legere/shop', 'layout')
  return { ok: true, message: action === 'approved' ? 'Approved: it shows on the product page now.' : action === 'hidden' ? 'Hidden from the website.' : 'Deleted.' }
}
