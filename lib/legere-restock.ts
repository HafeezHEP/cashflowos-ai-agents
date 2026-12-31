import 'server-only'
import { supabase, supabaseConfigured } from './supabase'
import { escHtml, isEmail, sendEmail } from './email'
import { sendMessage } from './telegram'
import { lwProducts } from './legere-db'
import { COLOURS, PRE_LAUNCH, stockKey } from './legere'
import { asLLang } from './legere-text'

// "Tell me when it's back": shoppers who asked on a sold-out size are saved on their waitlist
// lead (meta.restock). Whenever stock changes in the dashboard, this emails everyone whose
// piece is back (once each, in their own language) and takes them off that list.

export type RestockWish = { id: number; colour: string; size: string; side: 'id' | 'my'; lang?: string; at?: string }

const SITE = 'https://www.legerewear.com'
const TXT = {
  en: { subject: "It's back: {name}", hello: 'Good news!', body: '{name} is back in stock{opt}. You asked us to tell you, so you hear it first. Pieces are limited, so get yours soon.', btn: 'Shop it now', foot: 'You get this email because you asked to be told when this piece was back. We only send it once.' },
  ms: { subject: 'Sudah ada semula: {name}', hello: 'Berita baik!', body: '{name} sudah ada stok semula{opt}. Anda minta kami beritahu, jadi anda tahu dahulu. Stok terhad, dapatkan segera.', btn: 'Beli sekarang', foot: 'Anda menerima e-mel ini kerana anda minta diberitahu bila pakaian ini ada semula. Kami hanya menghantarnya sekali.' },
  id: { subject: 'Sudah tersedia lagi: {name}', hello: 'Kabar baik!', body: '{name} sudah tersedia lagi{opt}. Kamu minta kami kabari, jadi kamu tahu lebih dulu. Stok terbatas, segera dapatkan.', btn: 'Beli sekarang', foot: 'Kamu menerima email ini karena kamu minta dikabari saat produk ini tersedia lagi. Kami hanya mengirimnya sekali.' },
}

/** Email everyone waiting for a piece that is in stock again. Returns how many emails went out. */
export async function sendRestockEmails(): Promise<number> {
  if (!supabaseConfigured || PRE_LAUNCH) return 0 // nothing can be bought before launch
  const { data: leads } = await supabase.from('records').select('id,title,notes,meta')
    .eq('category', 'lead').eq('meta->>list', 'legere_waitlist').not('meta->restock', 'is', null)
  const waiting = (leads || []).filter(l => Array.isArray(l.meta?.restock) && l.meta.restock.length)
  if (!waiting.length) return 0
  const products = (await lwProducts()).filter(p => p.status === 'live' && !p.comingSoon)
  let sent = 0
  const told: string[] = []
  for (const lead of waiting) {
    const m = lead.meta || {}
    const keep: RestockWish[] = []
    const lines: string[] = []
    for (const w of m.restock as RestockWish[]) {
      const p = products.find(x => x.id === Number(w.id))
      const left = p ? Number(p.stock[w.side === 'id' ? 'id' : 'my']?.[stockKey(w.colour, w.size)] ?? 0) : 0
      if (!p || left <= 0 || !isEmail(m.email)) { keep.push(w); continue }
      const lang = asLLang(w.lang || m.lang)
      const t = TXT[lang]
      const name = p.name[lang] || p.name.en
      const opt = [w.colour ? COLOURS[w.colour]?.name[lang] : '', w.size].filter(Boolean).join(', ')
      const body = t.body.replace('{name}', name).replace('{opt}', opt ? ` (${opt})` : '')
      const link = `${SITE}/shop/${p.slug}?utm_source=email`
      const html = `<div style="font-family:Georgia,serif;max-width:520px;margin:auto;color:#1A1A1A;background:#F5F1EB;padding:28px">
<div style="text-align:center;color:#C8A87C;letter-spacing:4px;font-size:20px">LÉGÈRE WEAR</div>
<div style="text-align:center;color:#8FA998;letter-spacing:2px;font-size:11px;margin-bottom:22px">House of REVA</div>
<p style="font-size:20px;color:#6B4E3D">${escHtml(t.hello)}</p>
${p.image ? `<p style="text-align:center"><img src="${escHtml(p.image)}" alt="" width="260" style="border-radius:12px;max-width:100%"></p>` : ''}
<p style="font-family:Arial,sans-serif;font-size:14px;color:#5E5650;line-height:1.6">${escHtml(body)}</p>
<p style="text-align:center;margin:24px 0"><a href="${escHtml(link)}" style="display:inline-block;background:#8FA998;color:#fff;text-decoration:none;font-family:Arial,sans-serif;font-size:13px;letter-spacing:1px;padding:12px 26px;border-radius:999px">${escHtml(t.btn)}</a></p>
<p style="font-family:Arial,sans-serif;font-size:11px;color:#8A817A">${escHtml(t.foot)}</p>
<p style="font-style:italic;color:#5F7A68;text-align:center;margin-top:22px">Move. Breathe. Grow.</p></div>`
      const res = await sendEmail(String(m.email), t.subject.replace('{name}', name), html, `${t.hello}\n${body}\n${link}\n\n${t.foot}`, { fromName: 'Légère Wear', replyTo: 'hello@legerewear.com' }).catch(() => null)
      if (res?.ok) { sent++; lines.push(`${p.name.en}${opt ? ` (${opt})` : ''}`) } else keep.push(w)
    }
    if (lines.length) {
      const note = `Back-in-stock email sent ${new Date().toISOString().slice(0, 10)}: ${lines.join(', ')}`
      await supabase.from('records').update({ meta: { ...m, restock: keep, restock_sent: [...(m.restock_sent || []), note].slice(-20) }, notes: [lead.notes, note].filter(Boolean).join('\n').slice(-2000) }).eq('id', lead.id)
      told.push(`${m.email}: ${lines.join(', ')}`)
    }
  }
  const owner = process.env.OWNER_CHAT_ID?.trim()
  if (owner && told.length) {
    await sendMessage(owner, `📬 Légère Wear: ${sent} back-in-stock email${sent === 1 ? '' : 's'} sent\n${told.slice(0, 15).map(x => '• ' + escHtml(x)).join('\n')}`).catch(() => undefined)
  }
  return sent
}
