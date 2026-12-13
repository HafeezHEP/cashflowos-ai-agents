// scripts/seed-round2-web.mjs — SAMPLE data for the Websites & Sales Feed tab.
//
// Run once:   node --env-file=.env scripts/seed-round2-web.mjs
// Preview:    node --env-file=.env scripts/seed-round2-web.mjs --dry   (changes nothing)
//
// Adds (every row meta.sample = true, so Admin can remove them all at once):
//   • 3 websites: "HEP Academy (sample)" (digital, course), "Unit Trust site (sample)"
//     (unit_trust) and "Online Store (sample)" (store, shop, PAUSED). Each gets a random
//     API key; only its hash + last 4 characters are stored and the key is NEVER printed
//     (press "Replace key" on /websites to get a usable one).
//   • 30 days of daily visitors for each site (one 'traffic' row per site per day)
//   • ~15 sales over 30 days across the two active sites (cash_in rows, order ids SAMPLE-…)
//   • 6 website enquiries (lead rows, status 'new')
// Safe to run twice: existing sites, days, orders and leads are found and skipped.

import { createClient } from '@supabase/supabase-js'
import { createHash, randomBytes } from 'node:crypto'

const url = (process.env.SUPABASE_URL ?? '').trim().replace(/\/+$/, '').replace(/\/rest\/v\d+$/i, '')
const key = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim()
if (!url || !key || /YOUR-PROJECT|placeholder/i.test(url) || /placeholder/i.test(key)) {
  console.error('\n⚠️  SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set in .env. Nothing was changed.\n')
  process.exit(1)
}
const DRY = process.argv.includes('--dry')
const db = createClient(url, key, { auth: { persistSession: false } })

const todayMYT = () => new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10)
const addDays = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') + n * 86_400_000).toISOString().slice(0, 10)
const TODAY = todayMYT()
/** A created_at time at ~noon MYT on a given day. */
const noonOn = (day, minutes = 0) => new Date(Date.parse(day + 'T04:00:00Z') + minutes * 60_000).toISOString()

const SITES = [
  { title: 'HEP Academy (sample)', business: 'digital', kind: 'course', status: 'active', url: 'https://academy.example.com', base: 140 },
  { title: 'Unit Trust site (sample)', business: 'unit_trust', kind: 'unit_trust', status: 'active', url: 'https://unittrust.example.com', base: 60 },
  { title: 'Online Store (sample)', business: 'store', kind: 'shop', status: 'paused', url: 'https://store.example.com', base: 25 },
]

// [site index, days ago, product, RM, customer]
const SALES = [
  [0, 1, 'Starter e-book (sample)', 49, 'Aisyah Rahman'],
  [0, 2, 'Canva template pack (sample)', 29, 'Daniel Lim'],
  [0, 4, 'Online course: Budgeting basics (sample)', 199, 'Nurul Huda'],
  [0, 6, 'Starter e-book (sample)', 49, 'Kumar S.'],
  [0, 9, 'Notion planner (sample)', 39, 'Mei Ling'],
  [0, 11, 'Online course: Budgeting basics (sample)', 199, 'Farid Ismail'],
  [0, 14, 'Canva template pack (sample)', 29, 'Siti Aminah'],
  [0, 17, 'Starter e-book (sample)', 49, 'Jason Tan'],
  [0, 21, 'Webinar replay (sample)', 59, 'Priya N.'],
  [0, 26, 'Online course: Budgeting basics (sample)', 199, 'Hafiz Omar'],
  [1, 3, 'Financial planning session (sample)', 150, 'Lee Chong'],
  [1, 8, 'Retirement check-up session (sample)', 120, 'Zainab Yusof'],
  [1, 13, 'Financial planning session (sample)', 150, 'Arif Hakim'],
  [1, 19, 'Investor basics workshop (sample)', 80, 'Grace Wong'],
  [1, 24, 'Financial planning session (sample)', 150, 'Ramesh K.'],
]

// [site index, days ago, name, interest, message]
const LEADS = [
  [0, 0, 'Hana Zulkifli (sample)', 'Online course', 'Is there a payment plan for the course?'],
  [0, 5, 'Marcus Teo (sample)', 'Corporate training', 'Can you run this for my team of 10?'],
  [0, 12, 'Aina Sofea (sample)', 'Free e-book', 'Signed up for the free chapter.'],
  [1, 2, 'Encik Rahim (sample)', 'Free consultation', 'I want to start investing monthly for my kids.'],
  [1, 7, 'Cheryl Ong (sample)', 'Retirement planning', 'Please call me after 6 PM.'],
  [1, 16, 'Vinod Pillai (sample)', 'Free consultation', 'Looking at Islamic options.'],
]

const slug = (s) => s.toLowerCase().replace(/\(sample\)/, '').trim().replace(/[^a-z0-9]+/g, '.')
const phoneFor = (i) => `01${2 + (i % 7)}-${String(300 + i * 37).padStart(3, '0')} ${String(4000 + i * 811).slice(-4)}`

let added = 0
async function insert(row) {
  added++
  if (DRY) return { id: -added }
  const { data, error } = await db.from('records').insert(row).select('id').single()
  if (error) throw new Error(`insert failed (${row.category}): ${error.message}`)
  return data
}

// 1. Websites.
const siteIds = []
for (const s of SITES) {
  const { data: found } = await db.from('records').select('id').eq('category', 'website').eq('title', s.title).eq('meta->>sample', 'true').limit(1)
  if (found?.length) {
    siteIds.push(found[0].id)
    console.log(`• ${s.title}: already there`)
    continue
  }
  const k = 'hep_live_' + randomBytes(32).toString('base64url') // never printed
  const row = await insert({
    category: 'website', title: s.title, status: s.status, amount: 0,
    notes: 'Sample website. Press "Replace key" to get a working key.',
    meta: {
      sample: true, business: s.business, kind: s.kind, url: s.url,
      key_hash: createHash('sha256').update(k).digest('hex'), key_hint: k.slice(-4),
      key_created_at: new Date().toISOString(),
      last_event_at: s.status === 'paused' ? noonOn(addDays(TODAY, -12)) : new Date(Date.now() - 40 * 60_000).toISOString(),
    },
  })
  siteIds.push(row.id)
  console.log(`• ${s.title}: added`)
}

// 2. Traffic: 30 days per site (a weekly rhythm + gentle growth; the paused store stops 12 days ago).
let traffic = 0
for (let si = 0; si < SITES.length; si++) {
  const s = SITES[si]
  const id = siteIds[si]
  const { data: have } = DRY && id < 0 ? { data: [] } : await db.from('records').select('due_date').eq('category', 'traffic').eq('meta->>website_id', String(id))
  const haveDays = new Set((have ?? []).map((r) => r.due_date))
  for (let ago = 29; ago >= 0; ago--) {
    const day = addDays(TODAY, -ago)
    if (haveDays.has(day)) continue
    if (s.status === 'paused' && ago < 12) continue
    const dow = new Date(day + 'T00:00:00Z').getUTCDay()
    const weekly = dow === 0 || dow === 6 ? 0.75 : 1.1
    const wobble = 0.85 + ((ago * 37 + si * 11) % 30) / 100
    const visitors = Math.round(s.base * weekly * wobble * (1 + (29 - ago) / 60))
    await insert({ category: 'traffic', title: `Visitors — ${s.title} ${day}`, status: 'recorded', amount: 0, due_date: day, meta: { sample: true, website_id: id, visitors, business: s.business } })
    traffic++
  }
}
console.log(`• Traffic days added: ${traffic}`)

// 3. Sales (deduped on website_id + order_id, like the live feed).
let sales = 0
for (let i = 0; i < SALES.length; i++) {
  const [si, ago, product, amount, customer] = SALES[i]
  const id = siteIds[si]
  const order_id = `SAMPLE-${1001 + i}`
  if (!(DRY && id < 0)) {
    const { data: dup } = await db.from('records').select('id').eq('category', 'cash_in').eq('meta->>website_id', String(id)).eq('meta->>order_id', order_id).limit(1)
    if (dup?.length) continue
  }
  const day = addDays(TODAY, -ago)
  await insert({
    category: 'cash_in', title: `${SITES[si].title}: ${product}`, amount, status: 'paid', due_date: day, created_at: noonOn(day, i * 7),
    meta: { sample: true, customer, email: `${slug(customer)}@example.com`, business: SITES[si].business, website_id: id, order_id, product, source: 'website' },
  })
  sales++
}
console.log(`• Sales added: ${sales}`)

// 4. Website enquiries.
let leads = 0
for (let i = 0; i < LEADS.length; i++) {
  const [si, ago, name, interest, message] = LEADS[i]
  const id = siteIds[si]
  if (!(DRY && id < 0)) {
    const { data: dup } = await db.from('records').select('id').eq('category', 'lead').eq('title', name).eq('meta->>website_id', String(id)).limit(1)
    if (dup?.length) continue
  }
  const day = addDays(TODAY, -ago)
  await insert({
    category: 'lead', title: name, status: 'new', amount: 0, notes: message, created_at: noonOn(day, 90 + i * 13),
    meta: { sample: true, source: `Website: ${SITES[si].title}`, email: `${slug(name)}@example.com`, phone: phoneFor(i), interest, business: SITES[si].business, website_id: id },
  })
  leads++
}
console.log(`• Website enquiries added: ${leads}`)

console.log(DRY ? `\nDry run: would add ${added} rows. Nothing was changed.\n` : `\nDone: ${added} rows added.\n`)
