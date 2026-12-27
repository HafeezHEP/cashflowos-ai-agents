import { supabaseConfigured } from '@/lib/supabase'
import { ipOf, limited } from '@/lib/shop'
import { stopEmails, unsubOk } from '@/lib/sample-followup'

export const dynamic = 'force-dynamic'

// The unsubscribe link in shop marketing emails: ?id=<lead id>&t=<token>.
// GET shows a button (email scanners open links, so opening it must not unsubscribe anyone).
// POST does it: from that button, or straight from the mail app (List-Unsubscribe one-click).
const page = (body: string, status = 200) =>
  new Response(
    `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Unsubscribe · High End Point</title></head>` +
    `<body style="margin:0;background:#0E0F12;color:#F4F1EA;font-family:-apple-system,Segoe UI,Roboto,sans-serif;display:grid;place-items:center;min-height:100vh;padding:20px;box-sizing:border-box">` +
    `<main style="max-width:420px;text-align:center"><p style="color:#E3C46B;letter-spacing:.14em;font-weight:800">HIGH END POINT</p>${body}</main></body></html>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } },
  )
const msg = (en: string, ms: string) => `<p style="line-height:1.6">${en}<br><span style="color:#b9b4a8">${ms}</span></p>`

/** The lead id when the link is genuine, or the page to show instead. */
function check(req: Request): number | Response {
  if (!supabaseConfigured) return page(msg('Not available right now. Please try again later.', 'Tidak tersedia sekarang. Sila cuba lagi nanti.'), 503)
  if (limited('unsub:' + ipOf(req), 20)) return page(msg('Too many tries. Please wait a minute.', 'Terlalu banyak cubaan. Sila tunggu seminit.'), 429)
  const q = new URL(req.url).searchParams
  const id = Number(q.get('id'))
  if (!Number.isInteger(id) || id <= 0 || !unsubOk(id, q.get('t'))) return page(msg('This link is not valid. Reply STOP to our email instead.', 'Pautan ini tidak sah. Balas STOP kepada e-mel kami.'), 403)
  return id
}

export async function GET(req: Request) {
  const id = check(req)
  if (id instanceof Response) return id
  return page(msg('Stop emails about new worksheets and teaching tips?', 'Berhenti menerima e-mel lembaran kerja dan tip mengajar?') +
    `<form method="post"><button style="border:0;cursor:pointer;background:#E3C46B;color:#17181C;font:800 16px inherit;font-family:inherit;padding:14px 28px;border-radius:999px">Unsubscribe · Berhenti</button></form>`)
}

export async function POST(req: Request) {
  const id = check(req)
  if (id instanceof Response) return id
  const ok = await stopEmails(id).catch(e => { console.error('[SHOP] unsubscribe failed:', e); return false })
  return ok
    ? page(msg('Done. We will not send you these emails again.', 'Selesai. Kami tidak akan menghantar e-mel ini lagi.'))
    : page(msg('Something went wrong. Reply STOP to our email and we will remove you.', 'Ada masalah. Balas STOP kepada e-mel kami dan kami akan keluarkan anda.'), 500)
}
