import { revalidatePath } from 'next/cache'
import { supabase, supabaseConfigured } from '@/lib/supabase'
import { isEmail, sendEmail } from '@/lib/email'
import { sendMessage } from '@/lib/telegram'
import { apiBase, FILES_BUCKET, ipOf, limited, sampleEmail, shopBase, SHOP_REPLY_TO, SHOP_SITE_TITLE, shopSiteId, toProduct } from '@/lib/shop'
import { asLang, TEXT } from '@/lib/shop-text'

export const dynamic = 'force-dynamic'

// Free sample pages for a paid product (meta.sample_pdf in the private files bucket).
//   POST /api/shop/sample { productId, name, email, marketing, lang } → a lead in the Pipeline,
//        an email with the link, and { url } so the PDF opens straight away.
//   GET  /api/shop/sample?id=<product id> → a 2-minute signed link to the sample PDF.
// Samples are free, so the GET link needs no token; it is rate-limited per IP.

const clean = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001F\u007F<>]/g, '').trim().slice(0, max)

async function liveProduct(id: number) {
  if (!Number.isInteger(id) || id <= 0) return null
  const { data: row } = await supabase.from('records').select('id, title, status, amount, meta').eq('id', id).eq('category', 'shop_product').maybeSingle()
  const p = row ? toProduct(row) : null
  return p && p.live && p.samplePath ? p : null
}

export async function GET(req: Request) {
  if (!supabaseConfigured) return new Response('Not available.', { status: 503 })
  if (limited('smp-dl:' + ipOf(req), 20)) return new Response('Too many downloads at once. Please wait a minute and try again.', { status: 429 })
  const p = await liveProduct(Number(new URL(req.url).searchParams.get('id')))
  if (!p?.samplePath) return new Response('This sample is not available.', { status: 404 })
  const { data: signed, error } = await supabase.storage.from(FILES_BUCKET).createSignedUrl(p.samplePath, 120, { download: `${p.slug}-free-sample.pdf` })
  if (error || !signed?.signedUrl) return new Response('Could not prepare the sample. Please try again in a moment.', { status: 502 })
  return Response.redirect(signed.signedUrl, 302)
}

export async function POST(req: Request) {
  if (!supabaseConfigured) return Response.json({ ok: false }, { status: 503 })
  if (limited('smp:' + ipOf(req), 5)) return Response.json({ ok: false, error: 'Too many requests. Please wait a minute.' }, { status: 429 })
  const text = await req.text().catch(() => '')
  if (text.length > 4000) return Response.json({ ok: false }, { status: 413 })
  let b: Record<string, unknown>
  try { b = JSON.parse(text) } catch { return Response.json({ ok: false }, { status: 400 }) }
  const lang = asLang(b.lang)
  const t = TEXT[lang]
  const name = clean(b.name, 100)
  const email = clean(b.email, 200).toLowerCase()
  if (!name) return Response.json({ ok: false, error: t.err_name }, { status: 400 })
  if (!isEmail(email)) return Response.json({ ok: false, error: t.err_email }, { status: 400 })
  const p = await liveProduct(Number(b.productId))
  if (!p) return Response.json({ ok: false, error: t.err_generic }, { status: 404 })

  const base = shopBase(req.url)
  const link = `${apiBase(base)}/api/shop/sample?id=${p.id}`
  if (b.website) return Response.json({ ok: true, url: link }) // the hidden bot trap was filled in: no lead, no email

  const product = lang === 'ms' ? p.titleMs : p.title
  const siteId = await shopSiteId()
  await supabase.from('records').insert({
    category: 'lead', title: name, status: 'new', amount: 0, notes: `Downloaded the free sample of "${p.title}" (RM${p.price}) from the shop.`,
    meta: { source: `Website: ${SHOP_SITE_TITLE} (free sample)`, email, interest: p.title, product_id: p.id, business: 'digital', website_id: siteId ?? undefined, marketing_ok: b.marketing === true || undefined, lang },
  })
  const owner = process.env.OWNER_CHAT_ID?.trim()
  if (owner) {
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    await sendMessage(owner, `📄 Free sample: ${esc(p.title)} (${esc(name)})`).catch(() => undefined)
  }
  const mail = sampleEmail({ name, product, lang, link, productUrl: `${base}/p/${p.slug}` })
  await sendEmail(email, mail.subject, mail.html, mail.text, { replyTo: SHOP_REPLY_TO }).catch(() => undefined)
  revalidatePath('/leads')
  return Response.json({ ok: true, url: link })
}
