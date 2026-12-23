import { supabase, supabaseConfigured } from '@/lib/supabase'
import { DOWNLOAD_DAYS, FILES_BUCKET, ipOf, isRef, limited, MAX_DOWNLOADS, orderByRef, tokenOk } from '@/lib/shop'

export const dynamic = 'force-dynamic'

// GET /api/shop/file?o=<order ref>&t=<token> — the download link in the receipt.
// Checks: real token for that order, order paid, within 30 days, under 20 downloads.
// Then sends the buyer to a 2-minute signed link for the private file.
const page = (msg: string, status: number) =>
  new Response(
    `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>HEP Digital</title></head>` +
    `<body style="margin:0;background:#0E0F12;color:#F4F1EA;font-family:-apple-system,Segoe UI,Roboto,sans-serif;display:grid;place-items:center;min-height:100vh;padding:20px">` +
    `<div style="max-width:420px;text-align:center"><p style="color:#E3C46B;letter-spacing:.14em;font-weight:800">HIGH END POINT</p><p style="line-height:1.6">${msg}</p></div></body></html>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } },
  )

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string)

export async function GET(req: Request) {
  if (!supabaseConfigured) return page('The shop is not connected yet.', 503)
  if (limited('dl:' + ipOf(req), 30)) return page('Too many downloads at once. Please wait a minute and try again.', 429)
  const u = new URL(req.url)
  const ref = u.searchParams.get('o') ?? ''
  if (!isRef(ref) || !tokenOk(ref, u.searchParams.get('t'))) return page('This download link is not valid. Please use the link in your email.', 403)
  const o = await orderByRef(ref)
  if (!o || o.status !== 'paid') return page('This order is not paid yet. If you have just paid, wait a minute and try again.', 403)
  const paid = Date.parse(o.paidAt ?? '')
  if (Number.isFinite(paid) && Date.now() - paid > DOWNLOAD_DAYS * 86_400_000) {
    return page(`This link has expired (links work for ${DOWNLOAD_DAYS} days). Reply through our website with order no. ${ref} and we will send a new one.`, 410)
  }
  const { data: prod } = await supabase.from('records').select('meta').eq('id', o.productId).eq('category', 'shop_product').maybeSingle()
  // Big bundles come in parts (meta.parts: [{ path, name, label, label_ms }]), because one file may be at most 50 MB.
  const parts: { path: string; name: string; label: string; label_ms?: string }[] = Array.isArray(prod?.meta?.parts)
    ? prod.meta.parts.filter((p: { path?: unknown; name?: unknown; label?: unknown }) => typeof p?.path === 'string' && typeof p?.name === 'string' && typeof p?.label === 'string')
    : []
  const limit = MAX_DOWNLOADS * Math.max(1, parts.length)
  if (o.downloads >= limit) return page(`This link has been used ${limit} times. Contact us with order no. ${ref} for a new one.`, 410)

  let path = prod?.meta?.file_path
  let name = String(prod?.meta?.file_name || (typeof path === 'string' ? path.split('/').pop() : '') || 'download')
  if (parts.length > 1) {
    const p = Number(u.searchParams.get('p'))
    if (!Number.isInteger(p) || p < 1 || p > parts.length) {
      const base = `/api/shop/file?o=${encodeURIComponent(ref)}&t=${encodeURIComponent(u.searchParams.get('t') ?? '')}`
      const btn = (x: (typeof parts)[number], i: number) =>
        `<a href="${base}&p=${i + 1}" style="display:block;margin:10px 0;padding:14px 18px;border-radius:12px;background:#E3C46B;color:#0E0F12;font-weight:800;text-decoration:none">⬇ ${esc(x.label)}${x.label_ms ? `<br><span style="font-weight:600;font-size:13px">${esc(x.label_ms)}</span>` : ''}</a>`
      return page(`Your order comes in ${parts.length} files. Tap each one to download it.<br><span style="color:#b9b4a8;font-size:14px">Pesanan anda ada ${parts.length} fail. Tekan setiap satu untuk muat turun.</span>${parts.map(btn).join('')}`, 200)
    }
    path = parts[p - 1].path
    name = parts[p - 1].name
  }
  if (typeof path !== 'string' || !path) return page(`The file is being updated. Please try again later, or contact us with order no. ${ref}.`, 404)
  const { data: signed, error } = await supabase.storage.from(FILES_BUCKET).createSignedUrl(path, 120, { download: name })
  if (error || !signed?.signedUrl) return page('Could not prepare your download. Please try again in a moment.', 502)

  await supabase.from('records').update({ meta: { ...o.meta, downloads: o.downloads + 1, last_download_at: new Date().toISOString() } }).eq('id', o.id)
  return Response.redirect(signed.signedUrl, 302)
}
