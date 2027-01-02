// Makes the small copies of the shop's pictures (covers + inside pages) once and stores them in
// Supabase: shop-covers/small/<width>/<path>.webp. lib/small-pics.json lists the pictures that have them;
// any other picture is shown from its original, so a new product works before this is run.
// A changed picture needs a new file name: copies that exist are not made again.
// Run after adding products, then commit the list: node --env-file=.env scripts/small-pics.mjs
import { createClient } from '@supabase/supabase-js'
import { readFileSync, writeFileSync } from 'node:fs'
import sharp from 'sharp' // comes with Next

const WIDTHS = [640, 1200]
const LIST = new URL('../lib/small-pics.json', import.meta.url)
const db = createClient(process.env.SUPABASE_URL.trim().replace(/\/+$/, '').replace(/\/rest\/v\d+$/i, ''), process.env.SUPABASE_SERVICE_ROLE_KEY.trim(), { auth: { persistSession: false } })
const bucket = db.storage.from('shop-covers')

const { data, error } = await db.from('records').select('meta').eq('category', 'shop_product').limit(1000)
if (error) throw error
const used = new Set(data.flatMap(({ meta: m }) => [m?.cover_path, m?.cover_after_path, ...(Array.isArray(m?.gallery) ? m.gallery : [])]).filter(p => typeof p === 'string' && p))
let done = []
try { done = JSON.parse(readFileSync(LIST, 'utf8')) } catch (e) { if (e.code !== 'ENOENT') throw e }
const have = new Set(done.filter(p => used.has(p)))
const todo = [...used].filter(p => !have.has(p))

let bytes = 0, failed = 0
async function make(path) {
  const { data: file, error } = await bucket.download(path)
  if (error) throw error
  const original = Buffer.from(await file.arrayBuffer())
  for (const w of WIDTHS) {
    const small = await sharp(original).rotate().resize({ width: w, withoutEnlargement: true }).webp({ quality: 75 }).toBuffer()
    const { error } = await bucket.upload(`small/${w}/${path}.webp`, small, { contentType: 'image/webp', cacheControl: '31536000', upsert: true })
    if (error) throw error
    bytes += small.length
  }
  have.add(path)
}
await Promise.all(Array.from({ length: 8 }, async () => {
  for (let p; (p = todo.pop()); ) await make(p).catch(e => { failed++; console.error('FAILED', p, e.message) })
}))
writeFileSync(LIST, JSON.stringify([...have].sort(), null, 1) + '\n')
console.log(`${have.size} of ${used.size} pictures have small copies, ${Math.round(bytes / 1024)} KB added, ${failed} failed`)
process.exitCode = failed ? 1 : 0
