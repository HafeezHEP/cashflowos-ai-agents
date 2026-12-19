// One-time setup for the digital products shop (lib/shop.ts):
//   • storage buckets: 'shop-files' (private, 50 MB) and 'shop-covers' (public, 5 MB images)
//   • 4 sample products (meta.sample = true) so the shop isn't empty. Edit or delete them
//     on the dashboard's Online Shop page. The free one has a small real PDF.
// Run: node --env-file=.env scripts/setup-shop.mjs   (safe to run again: skips what exists)
import { createClient } from '@supabase/supabase-js'

const db = createClient(process.env.SUPABASE_URL.trim().replace(/\/+$/, ''), process.env.SUPABASE_SERVICE_ROLE_KEY.trim(), { auth: { persistSession: false } })

for (const [id, opts] of [
  ['shop-files', { public: false, fileSizeLimit: 50 * 1024 * 1024 }],
  ['shop-covers', { public: true, fileSizeLimit: 5 * 1024 * 1024, allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'] }],
]) {
  const { error } = await db.storage.createBucket(id, opts)
  console.log(id, error ? (/exist/i.test(error.message) ? 'already there' : 'ERROR ' + error.message) : 'created')
}

/** A tiny one-page PDF with a few lines of text (no library needed). */
function pdf(lines) {
  const esc = s => s.replace(/[\\()]/g, m => '\\' + m)
  const stream = 'BT /F1 22 Tf 60 760 Td (' + esc(lines[0]) + ') Tj /F1 12 Tf 0 -36 Td ' +
    lines.slice(1).map(l => '(' + esc(l) + ') Tj 0 -20 Td').join(' ') + ' ET'
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  let out = '%PDF-1.4\n'
  const offs = []
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n` })
  const x = out.length
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map(n => String(n).padStart(10, '0') + ' 00000 n \n').join('')
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`
  return Buffer.from(out, 'latin1')
}

const { data: have } = await db.from('records').select('id').eq('category', 'shop_product').limit(1)
if (have?.length) {
  console.log('products already exist — samples skipped')
  process.exit(0)
}

const freePath = 'files/sample-money-checklist.pdf'
const up = await db.storage.from('shop-files').upload(freePath, pdf([
  'Monthly Money Checklist',
  'A free sample from High End Point.',
  '',
  '[ ] Write down every income for the month',
  '[ ] List fixed bills: rent, car, phone, insurance',
  '[ ] Set a weekly spending limit',
  '[ ] Move savings out on payday, not at month end',
  '[ ] Check subscriptions you no longer use',
  '[ ] Review: what went well, what to change',
  '',
  'Replace this file with your own on the Online Shop page.',
]), { contentType: 'application/pdf', upsert: true })
console.log('sample pdf', up.error ? 'ERROR ' + up.error.message : 'uploaded')

const P = (title, title_ms, kind, amount, extra) => ({ category: 'shop_product', title, status: 'live', amount, meta: { business: 'digital', sample: true, kind, title_ms, ...extra } })
const rows = [
  P('Family Budget Blueprint', 'Pelan Bajet Keluarga', 'ebook', 39, {
    slug: 'family-budget-blueprint', featured: true, old_price: 59, sort: 1,
    short: 'A step-by-step guide to take control of your household money in 30 days.',
    short_ms: 'Panduan langkah demi langkah untuk mengawal kewangan keluarga dalam 30 hari.',
    bullets: '62-page PDF guide\nThe 50/30/20 plan, adapted for Malaysian families\nHow to clear debt faster\nPrintable monthly worksheets',
    bullets_ms: 'Panduan PDF 62 muka surat\nPelan 50/30/20 untuk keluarga Malaysia\nCara melangsaikan hutang lebih cepat\nLembaran kerja bulanan boleh cetak',
    body: 'Sample product. Replace this text with your own description on the Online Shop page.',
    body_ms: 'Produk contoh. Gantikan teks ini dengan penerangan anda di halaman Online Shop.',
  }),
  P('Small Business Cash Flow Tracker', 'Penjejak Aliran Tunai Perniagaan Kecil', 'template', 49, {
    slug: 'cash-flow-tracker', featured: true, sort: 2,
    short: 'A ready-made Google Sheets and Excel template to see where every ringgit goes.',
    short_ms: 'Templat Google Sheets dan Excel siap guna untuk lihat ke mana setiap ringgit pergi.',
    bullets: 'Works in Excel and Google Sheets\nMonthly and yearly dashboards\nAutomatic charts\nVideo walkthrough included',
    bullets_ms: 'Boleh guna di Excel dan Google Sheets\nPapan pemuka bulanan dan tahunan\nCarta automatik\nTermasuk video panduan',
    body: 'Sample product. Replace this text with your own description on the Online Shop page.',
  }),
  P('Social Media Content Planner', 'Perancang Kandungan Media Sosial', 'tool', 29, {
    slug: 'content-planner', sort: 3,
    short: '90 days of post ideas, captions and a planner to stay consistent.',
    short_ms: '90 hari idea hantaran, kapsyen dan perancang supaya anda konsisten.',
    bullets: '90 ready-to-use post ideas\nCaption templates in English and BM\nPrintable and digital planner',
    bullets_ms: '90 idea hantaran siap guna\nTemplat kapsyen BI dan BM\nPerancang boleh cetak dan digital',
    body: 'Sample product. Replace this text with your own description on the Online Shop page.',
  }),
  P('Monthly Money Checklist', 'Senarai Semak Wang Bulanan', 'ebook', 0, {
    slug: 'monthly-money-checklist', sort: 4,
    short: 'A free one-page checklist to start every month on the right foot.',
    short_ms: 'Senarai semak percuma satu muka surat untuk memulakan setiap bulan dengan betul.',
    bullets: 'One-page printable PDF\n6 simple monthly habits',
    bullets_ms: 'PDF satu muka surat boleh cetak\n6 tabiat bulanan yang mudah',
    file_path: freePath, file_name: 'Monthly-Money-Checklist.pdf',
  }),
]
const { error } = await db.from('records').insert(rows)
console.log('sample products', error ? 'ERROR ' + error.message : rows.length + ' added')
