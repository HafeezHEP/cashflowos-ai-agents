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
  if (o.downloads >= MAX_DOWNLOADS) return page(`This link has been used ${MAX_DOWNLOADS} times. Contact us with order no. ${ref} for a new one.`, 410)

  const { data: prod } = await supabase.from('records').select('meta').eq('id', o.productId).eq('category', 'shop_product').maybeSingle()
  const path = prod?.meta?.file_path
  if (typeof path !== 'string' || !path) return page(`The file is being updated. Please try again later, or contact us with order no. ${ref}.`, 404)
  const name = String(prod?.meta?.file_name || path.split('/').pop() || 'download')
  const { data: signed, error } = await supabase.storage.from(FILES_BUCKET).createSignedUrl(path, 120, { download: name })
  if (error || !signed?.signedUrl) return page('Could not prepare your download. Please try again in a moment.', 502)

  await supabase.from('records').update({ meta: { ...o.meta, downloads: o.downloads + 1, last_download_at: new Date().toISOString() } }).eq('id', o.id)
  return Response.redirect(signed.signedUrl, 302)
}
