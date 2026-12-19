import { revalidatePath } from 'next/cache'
import { supabase, supabaseConfigured } from '@/lib/supabase'
import { isEmail } from '@/lib/email'
import { sendMessage } from '@/lib/telegram'
import { ipOf, limited, SHOP_SITE_TITLE, shopSiteId } from '@/lib/shop'

export const dynamic = 'force-dynamic'

// POST /api/shop/enquiry — the shop's "Ask us anything" form → a new lead in the
// Pipeline (business: Digital Products) + a Telegram ping. 3 a minute per IP.
const clean = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max)

export async function POST(req: Request) {
  if (!supabaseConfigured) return Response.json({ ok: false }, { status: 503 })
  if (limited('enq:' + ipOf(req), 3)) return Response.json({ ok: false }, { status: 429 })
  const text = await req.text().catch(() => '')
  if (text.length > 6000) return Response.json({ ok: false }, { status: 413 })
  let b: Record<string, unknown>
  try { b = JSON.parse(text) } catch { return Response.json({ ok: false }, { status: 400 }) }
  if (b.website) return Response.json({ ok: true }) // the hidden bot trap was filled in
  const name = clean(b.name, 100)
  const email = clean(b.email, 200).toLowerCase()
  const phone = clean(b.phone, 20)
  const message = clean(b.message, 2000)
  if (!name || !isEmail(email)) return Response.json({ ok: false }, { status: 400 })
  if (phone && !/^[0-9+()\-.\s]{6,20}$/.test(phone)) return Response.json({ ok: false }, { status: 400 })

  const siteId = await shopSiteId()
  const { error } = await supabase.from('records').insert({
    category: 'lead', title: name, status: 'new', amount: 0, notes: message || null,
    meta: { source: `Website: ${SHOP_SITE_TITLE}`, email, phone: phone || undefined, business: 'digital', website_id: siteId ?? undefined },
  })
  if (error) return Response.json({ ok: false }, { status: 500 })
  const owner = process.env.OWNER_CHAT_ID?.trim()
  if (owner) {
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    await sendMessage(owner, `📝 New shop enquiry: ${esc(name)}${message ? `\n<i>${esc(message.slice(0, 200))}</i>` : ''}`).catch(() => undefined)
  }
  revalidatePath('/leads')
  return Response.json({ ok: true })
}
