// scripts/seed-round2-ut.mjs — sample data for the Unit Trust tab.
//
//   node --env-file=.env scripts/seed-round2-ut.mjs
//
// Adds, all with meta.sample = true and a seed_key (a key that already exists is skipped,
// so running it again changes nothing):
//   • 6 clients (reuses sample customers already tagged Unit Trust, adds the rest)
//   • 10 holdings over the past 14 months in clearly FAKE funds ("TA (Sample) …"),
//     sales charge 5.5%, share 70% (placeholder rates, not real ones)
//   • the linked Cash In commission rows (older ones paid, recent ones waiting)
//   • 1 licence expiring in about 75 days, with its 60/30/7-day reminders
//   • 4 CPD entries
// Admin → "Delete sample data" removes them all.

import { createClient } from '@supabase/supabase-js'

const url = (process.env.SUPABASE_URL ?? '').trim().replace(/\/+$/, '').replace(/\/rest\/v\d+$/i, '')
const key = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim()
if (!url || !key || /YOUR-PROJECT|placeholder/i.test(url)) {
  console.error('⚠️  SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set in .env. Nothing was added.')
  process.exit(1)
}
const sb = createClient(url, key, { auth: { persistSession: false } })
const BATCH = 'hep-ut-round2'
const BIZ = 'unit_trust'
const CHARGE = 5.5
const SHARE = 70

// ---------- dates (Malaysia time) ----------
const today = new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10)
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
const addMonths = (iso, n) => {
  const [y, m, d] = iso.split('-').map(Number)
  const first = new Date(Date.UTC(y, m - 1 + n, 1))
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate()
  return new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(d, last))).toISOString().slice(0, 10)
}
const round2 = n => Math.round(n * 100) / 100

// ---------- helpers ----------
const { data: existingRows, error: readErr } = await sb.from('records').select('id, category, title, meta').eq('meta->>sample', 'true')
if (readErr) { console.error('Could not read sample rows:', readErr.message); process.exit(1) }
const byKey = new Map((existingRows ?? []).filter(r => r.meta?.seed_key).map(r => [r.meta.seed_key, r]))
let added = 0

async function ensure(seedKey, row) {
  const have = byKey.get(seedKey)
  if (have) return have.id
  const meta = { ...(row.meta ?? {}), sample: true, seed_key: seedKey, seed_batch: BATCH }
  const { data, error } = await sb.from('records').insert({ amount: 0, ...row, meta }).select('id').single()
  if (error) { console.error(`  could not add ${seedKey}: ${error.message}`); return null }
  byKey.set(seedKey, { id: data.id, category: row.category, title: row.title, meta })
  added++
  console.log(`+ ${row.category} "${row.title}"`)
  return data.id
}

// ---------- 1. six clients ----------
const NEW_NAMES = ['Aisyah Rahman', 'Tan Mei Ling', 'Rajesh Kumar', 'Nurul Huda', 'Lim Wei Jie', 'Farid Ismail']
const reuse = (existingRows ?? [])
  .filter(r => r.category === 'customer' && r.meta?.business === BIZ)
  .sort((a, b) => a.id - b.id)
  .slice(0, 6)
const clients = reuse.map(r => ({ id: r.id, name: r.title }))
for (const name of NEW_NAMES) {
  if (clients.length >= 6) break
  if (clients.some(c => c.name.toLowerCase() === name.toLowerCase())) continue
  const slug = name.toLowerCase().replace(/[^a-z]+/g, '.')
  const id = await ensure(`ut-client-${slug}`, {
    category: 'customer', title: name, status: 'active',
    meta: { business: BIZ, email: `${slug}@example.com`, since: addMonths(today, -14) },
  })
  if (id) clients.push({ id, name })
}
console.log(`Clients: ${clients.map(c => c.name).join(', ')}`)

// ---------- 2. ten holdings + commission ----------
const FUNDS = [
  ['TA (Sample) Growth Fund', 'Equity'],
  ['TA (Sample) Islamic Income Fund', 'Islamic Bond'],
  ['TA (Sample) Balanced Fund', 'Balanced'],
  ['TA (Sample) Money Market Fund', 'Money Market'],
  ['TA (Sample) Islamic Equity Fund', 'Islamic Equity'],
]
// [client index, fund index, txn, RM, days ago]
const PLAN = [
  [0, 0, 'initial', 20000, 420],
  [1, 1, 'initial', 15000, 365],
  [2, 2, 'initial', 30000, 330],
  [3, 0, 'initial', 10000, 270],
  [1, 1, 'top-up', 5000, 200],
  [4, 4, 'initial', 25000, 160],
  [0, 0, 'top-up', 8000, 100],
  [5, 2, 'initial', 12000, 45],
  [2, 2, 'redeem', 5000, 25],
  [4, 4, 'top-up', 6000, 10],
]
for (const [i, [ci, fi, txn, amount, ago]] of PLAN.entries()) {
  const client = clients[ci % clients.length]
  if (!client) continue
  const [fund, fundType] = FUNDS[fi]
  const date = addDays(today, -ago)
  const commission = txn === 'redeem' ? 0 : round2(amount * CHARGE / 100 * SHARE / 100)
  const hKey = `ut-holding-${i + 1}`
  const existed = byKey.has(hKey)
  const hId = await ensure(hKey, {
    category: 'holding', title: client.name, status: 'active', amount, due_date: date,
    notes: txn === 'redeem' ? 'Partial redeem (sample).' : null,
    meta: {
      business: BIZ, customer_id: client.id, fund, fund_type: fundType, txn,
      sales_charge_pct: CHARGE, share_pct: SHARE, commission, commission_manual: false,
      review_date: addMonths(date, 12),
    },
  })
  if (!hId || existed || commission <= 0) continue
  const paid = ago > 60 // older ones received, recent ones still waiting
  const cId = await ensure(`ut-commission-${i + 1}`, {
    category: 'cash_in', title: `Commission — ${client.name} (${fund})`, amount: commission,
    status: paid ? 'paid' : 'waiting', due_date: addDays(date, 30),
    meta: { business: BIZ, holding_id: hId, customer: client.name, customer_id: client.id, source: 'unit_trust', ...(paid ? { received_on: addDays(date, 30) } : {}) },
  })
  if (cId) {
    const h = byKey.get(hKey)
    await sb.from('records').update({ meta: { ...h.meta, cash_in_id: cId } }).eq('id', hId)
  }
}

// ---------- 3. licence + reminders ----------
const expiry = addDays(today, 75)
const licKey = 'ut-licence-1'
const licExisted = byKey.has(licKey)
const licTitle = 'UTS Consultant licence (sample)'
const licId = await ensure(licKey, {
  category: 'licence', title: licTitle, status: 'active', due_date: expiry,
  meta: { number: 'SAMPLE-0000', body: 'FIMM' },
})
if (licId && !licExisted) {
  const ids = []
  for (const days of [60, 30, 7]) {
    const on = addDays(expiry, -days)
    if (on < today) continue
    const rId = await ensure(`ut-licence-1-rem-${days}`, {
      category: 'reminder', title: `Renew ${licTitle} — expires ${expiry} (${days} days left)`, status: 'pending', due_date: on,
      meta: { for: 'me', time: '09:00', repeat: 'none', link: '/unit-trust', licence_id: licId },
    })
    if (rId) ids.push(rId)
  }
  const l = byKey.get(licKey)
  await sb.from('records').update({ meta: { ...l.meta, reminder_ids: ids } }).eq('id', licId)
}

// ---------- 4. CPD ----------
const CPD = [
  ['Ethics & compliance refresher (sample)', 300, 2, 'Sample Training Provider'],
  ['Shariah investing basics (sample)', 200, 3, 'Sample Academy'],
  ['Client suitability workshop (sample)', 90, 2, 'Sample Training Provider'],
  ['Market outlook briefing (sample)', 30, 1, 'Sample Fund House'],
]
for (const [i, [title, ago, points, provider]] of CPD.entries()) {
  const date = addDays(today, -ago)
  await ensure(`ut-cpd-${i + 1}`, {
    category: 'cpd', title, status: 'done', due_date: date,
    meta: { points, provider, year: date.slice(0, 4) },
  })
}

// ---------- 5. settings row (defaults for the sale form) ----------
const { data: setting } = await sb.from('records').select('id').eq('category', 'setting').eq('title', 'unit_trust').maybeSingle()
if (!setting) {
  await sb.from('records').insert({ category: 'setting', title: 'unit_trust', status: 'active', amount: 0, meta: { default_sales_charge: CHARGE, default_share: SHARE, cpd_target: 10 } })
  console.log('+ setting "unit_trust"')
}

console.log(`\nDone. Added ${added} sample row(s). Run again any time: existing ones are skipped.`)
