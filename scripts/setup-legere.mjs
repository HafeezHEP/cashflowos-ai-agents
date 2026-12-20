// One-time setup for Légère Wear (lib/legere.ts): sample products in brand colours
// (meta.sample = true, coming soon) so the Shop isn't empty. Prices are placeholders:
// change them on the dashboard. Run: node --env-file=.env scripts/setup-legere.mjs
// Safe to run again: skips products whose slug already exists.
import { createClient } from '@supabase/supabase-js'

const db = createClient(process.env.SUPABASE_URL.trim().replace(/\/+$/, ''), process.env.SUPABASE_SERVICE_ROLE_KEY.trim(), { auth: { persistSession: false } })
const SIZES = ['XS', 'S', 'M', 'L', 'XL']

const products = [
  {
    slug: 'ruang-wear-set', kind: 'set', shape: 'set', featured: true, colours: ['sage', 'peach', 'mocha'], sizes: SIZES, idr: 389000, myr: 129,
    name: { en: 'Ruang Wear Set', ms: 'Set Ruang Wear', id: 'Set Ruang Wear' },
    desc: {
      en: 'Our signature set: a supportive sports bra and high-waist leggings in matching brand colours. Soft, light and made to move with you.',
      ms: 'Set ikonik kami: coli sukan yang menyokong dan legging pinggang tinggi dalam warna jenama yang sepadan. Lembut, ringan dan selesa untuk bergerak.',
      id: 'Set andalan kami: sports bra yang menopang dan legging high-waist dengan warna senada. Lembut, ringan dan nyaman dipakai bergerak.',
    },
  },
  {
    slug: 'breathe-sports-bra', kind: 'top', shape: 'bra', featured: true, colours: ['sage', 'peach', 'mocha'], sizes: SIZES, idr: 189000, myr: 65,
    name: { en: 'Breathe Sports Bra', ms: 'Coli Sukan Breathe', id: 'Sports Bra Breathe' },
    desc: {
      en: 'Medium support with a soft, smooth feel. Wear it alone or under a loose top.',
      ms: 'Sokongan sederhana dengan rasa lembut dan licin. Pakai sendiri atau di bawah baju longgar.',
      id: 'Topangan sedang dengan bahan lembut dan halus. Bisa dipakai sendiri atau di dalam atasan longgar.',
    },
  },
  {
    slug: 'move-high-waist-leggings', kind: 'bottom', shape: 'leggings', featured: true, colours: ['sage', 'peach', 'mocha'], sizes: SIZES, idr: 229000, myr: 79,
    name: { en: 'Move High-Waist Leggings', ms: 'Legging Pinggang Tinggi Move', id: 'Legging High-Waist Move' },
    desc: {
      en: 'Full-length, high-waist leggings that stay in place from your first stretch to your last set.',
      ms: 'Legging panjang pinggang tinggi yang kekal di tempatnya dari regangan pertama hingga set terakhir.',
      id: 'Legging panjang high-waist yang tetap di tempatnya dari peregangan pertama sampai set terakhir.',
    },
  },
  {
    slug: 'peach-yoga-mat', kind: 'accessory', shape: 'mat', featured: true, colours: ['peach'], sizes: [], idr: 299000, myr: 99,
    name: { en: 'Peach Yoga Mat', ms: 'Tikar Yoga Pic', id: 'Matras Yoga Peach' },
    desc: {
      en: 'Our signature mat in Peach Terracotta with a small gold logo. The colour of Ruang Gerak.',
      ms: 'Tikar ikonik kami dalam warna Peach Terracotta dengan logo emas kecil. Warna Ruang Gerak.',
      id: 'Matras andalan kami berwarna Peach Terracotta dengan logo emas kecil. Warna Ruang Gerak.',
    },
  },
  {
    slug: 'legere-bottle', kind: 'accessory', shape: 'bottle', featured: false, colours: ['steel'], sizes: [], idr: 120000, myr: 45,
    name: { en: 'Légère Bottle', ms: 'Botol Légère', id: 'Botol Légère' },
    desc: {
      en: 'Stainless steel with a soft-gold lid and a small LÉGÈRE WEAR mark.',
      ms: 'Keluli tahan karat dengan penutup emas lembut dan tanda kecil LÉGÈRE WEAR.',
      id: 'Stainless steel dengan tutup soft gold dan tulisan kecil LÉGÈRE WEAR.',
    },
  },
  {
    slug: 'house-of-reva-tote', kind: 'accessory', shape: 'tote', featured: false, colours: ['off'], sizes: [], idr: 99000, myr: 35,
    name: { en: 'House of REVA Tote', ms: 'Beg Tote House of REVA', id: 'Tote Bag House of REVA' },
    desc: {
      en: 'Off-white canvas with gold-foil LÉGÈRE WEAR House of REVA. Free with orders over Rp 500.000 in Indonesia.',
      ms: 'Kanvas putih gading dengan cetakan kerajang emas LÉGÈRE WEAR House of REVA.',
      id: 'Kanvas off-white dengan sablon gold foil LÉGÈRE WEAR House of REVA. Gratis untuk belanja di atas Rp 500.000.',
    },
  },
]

const { data: existing } = await db.from('records').select('id,meta').eq('category', 'lw_product')
const have = new Set((existing || []).map(r => r.meta?.slug))
for (const p of products) {
  if (have.has(p.slug)) { console.log('skip', p.slug); continue }
  const { slug, idr, myr, ...rest } = p
  const { error } = await db.from('records').insert({
    category: 'lw_product', title: p.name.en, status: 'live', amount: myr,
    meta: { ...rest, slug, idr, myr, coming_soon: true, sample: true, business: 'store', stock: { id: {}, my: {} } },
  })
  console.log(p.slug, error ? 'ERROR ' + error.message : 'added')
}
