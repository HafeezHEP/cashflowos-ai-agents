// scripts/seed-round1-crm.mjs — Round 1 (CRM) touch-up for the SAMPLE data.
//
// Run once:   node --env-file=.env scripts/seed-round1-crm.mjs
// Preview:    node --env-file=.env scripts/seed-round1-crm.mjs --dry   (changes nothing)
//
// What it does, ONLY to sample rows (meta.sample = true):
//   1. Gives every business-owned sample row (leads, customers, cash in/out, invoices,
//      content, tasks, products, purchase orders) a meta.business — digital,
//      unit_trust or store — picked from words in the row, else spread evenly.
//   2. Gives sample leads and customers a made-up email (@example.com) and a
//      Malaysian-style phone number (012-345 6789) when they have none.
// Real (non-sample) rows are never read for changes or touched. Rows that already
// have a business / email / phone keep them, so running it twice changes nothing.

import { createClient } from '@supabase/supabase-js'

const url = (process.env.SUPABASE_URL ?? '').trim().replace(/\/+$/, '').replace(/\/rest\/v\d+$/i, '')
const key = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim()
if (!url || !key || /YOUR-PROJECT|placeholder/i.test(url) || /placeholder/i.test(key)) {
  console.error('\n⚠️  SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set in .env. Nothing was changed.\n')
  process.exit(1)
}
const DRY = process.argv.includes('--dry')
const db = createClient(url, key, { auth: { persistSession: false } })

const SCOPED = ['lead', 'customer', 'cash_in', 'cash_out', 'invoice', 'content', 'task', 'product', 'po']

// Words that point at one business. First match wins.
const HINTS = [
  ['unit_trust', /unit trust|\bfund|portfolio|invest|asnb|\bprs\b|retire|epf|kwsp|wealth|dividend|financial plan/i],
  ['digital', /e-?book|course|template|digital|canva|notion|preset|webinar|online|\bads?\b|reel|tiktok|instagram|facebook|youtube|software|subscription|domain|hosting|landing page|funnel|newsletter/i],
  ['store', /stock|shop|store|retail|supplier|carton|inventory|delivery|courier|packag|warehouse|\brent\b|walk-in|\bpo-|bundle|unit\b|pcs/i],
]
// When nothing matches: a sensible default spread per kind of row.
const ROTATION = {
  lead: ['digital', 'unit_trust', 'store'],
  customer: ['unit_trust', 'digital', 'store'],
  cash_in: ['digital', 'unit_trust', 'store'],
  cash_out: ['digital', 'store', 'unit_trust'],
  invoice: ['unit_trust', 'digital', 'store'],
  content: ['digital', 'digital', 'unit_trust'],
  task: ['digital', 'unit_trust', 'store'],
  product: ['store', 'store', 'digital'],
  po: ['store'],
}

// The customer a row is about, so the same customer lands in the same business
// across leads, customers, invoices and payments ("Chong Wei — CWJ Auto" → "cwj auto").
const norm = (s) => String(s ?? '').trim().toLowerCase()
function partyOf(r) {
  const t = String(r.title ?? '')
  if (r.category === 'customer' || r.category === 'invoice') return norm(t)
  if (r.category === 'lead') return norm(t.split(' — ')[1] ?? t)
  if (r.category === 'cash_in') return norm(r.meta?.customer || t.split(/ — | · /).slice(-1)[0])
  return ''
}
const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
const ALL = ['digital', 'unit_trust', 'store']
const byParty = new Map() // customer name → business, filled as we go

function pickBusiness(r, i) {
  const party = partyOf(r)
  if (party && byParty.has(party)) return byParty.get(party)
  // A customer's rows are read by name + notes only (line items like "delivery" or
  // "10 units" would pull everything into the store); other rows use all their text.
  const extra = party ? [] : Object.values(r.meta ?? {}).filter((v) => typeof v === 'string')
  const text = [r.title, r.notes, ...extra].join(' ')
  let biz = null
  for (const [b, re] of HINTS) if (re.test(text)) { biz = b; break }
  if (!biz) biz = party ? ALL[hash(party) % 3] : (ROTATION[r.category] ?? ALL)[i % (ROTATION[r.category] ?? ALL).length]
  if (party) byParty.set(party, biz)
  return biz
}

// A made-up but realistic-looking contact, stable for the same row.
const slug = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '').slice(0, 30) || 'contact'
function fakePhone(id) {
  const prefixes = ['012', '013', '014', '016', '017', '018', '019']
  const h = Number(id) * 2654435761 % 4294967296
  const digits = String(1000000 + (h % 9000000)).slice(-7)
  return `${prefixes[Number(id) % prefixes.length]}-${digits.slice(0, 3)} ${digits.slice(3)}`
}

const { data, error } = await db
  .from('records')
  .select('id, title, category, notes, meta, created_at')
  .eq('meta->>sample', 'true')
  .in('category', SCOPED)
  .order('created_at', { ascending: true })
if (error) {
  console.error('Could not read the sample rows:', error.message)
  process.exit(1)
}

// Customers first, then leads, then everything else, so names line up with customers.
const ORDER = { customer: 0, lead: 1 }
const rows = [...(data ?? [])].sort((a, b) => (ORDER[a.category] ?? 2) - (ORDER[b.category] ?? 2))
for (const r of rows) if (r.meta?.business && partyOf(r) && !byParty.has(partyOf(r))) byParty.set(partyOf(r), r.meta.business)

const seen = {}
let changed = 0
for (const r of rows) {
  if (r.meta?.sample !== true) continue // belt and braces: never touch real rows
  const meta = { ...(r.meta ?? {}) }
  const notes = []
  const i = (seen[r.category] = (seen[r.category] ?? -1) + 1)

  if (!meta.business) {
    meta.business = pickBusiness(r, i)
    notes.push(`business=${meta.business}`)
  }
  if (r.category === 'lead' || r.category === 'customer') {
    if (!meta.email) {
      meta.email = `${slug(String(r.title).split(' — ')[0])}@example.com`
      notes.push(`email=${meta.email}`)
    }
    if (!meta.phone) {
      meta.phone = fakePhone(r.id)
      notes.push(`phone=${meta.phone}`)
    }
  }
  if (!notes.length) continue

  console.log(`${DRY ? '[dry] ' : ''}#${r.id} ${r.category} "${r.title}": ${notes.join(', ')}`)
  if (!DRY) {
    // Only update while it is still a sample row (guards against a race with real edits).
    const { error: e } = await db.from('records').update({ meta }).eq('id', r.id).eq('meta->>sample', 'true')
    if (e) {
      console.error(`  could not update #${r.id}: ${e.message}`)
      continue
    }
  }
  changed++
}

console.log(`\n${DRY ? 'Would update' : 'Updated'} ${changed} sample row(s) of ${data?.length ?? 0}. Real rows were not touched.`)
