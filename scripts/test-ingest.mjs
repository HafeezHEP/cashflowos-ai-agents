// scripts/test-ingest.mjs — tests the website feed (POST /api/ingest) WITHOUT a server.
//
// Run:   node --no-warnings --env-file=.env scripts/test-ingest.mjs
//
// It calls handleIngest() from lib/websites.ts directly (Node runs the .ts file as is),
// against the real database, using a TEMPORARY sample website + key it makes itself.
// Telegram is NOT called: the "owner ping" is captured in memory and checked.
// Everything it creates (website, sales, leads, traffic) is deleted at the end,
// even when a test fails. The key is never printed.

import { createClient } from '@supabase/supabase-js'

const url = (process.env.SUPABASE_URL ?? '').trim().replace(/\/+$/, '').replace(/\/rest\/v\d+$/i, '')
const key = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim()
if (!url || !key || /YOUR-PROJECT|placeholder/i.test(url) || /placeholder/i.test(key)) {
  console.error('\n⚠️  SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set in .env.\n')
  process.exit(1)
}
const db = createClient(url, key, { auth: { persistSession: false } })
const { handleIngest, newSiteKey, parseIngestBody, bearerKey, todayMYT, resetRateLimit } = await import('../lib/websites.ts')

const pings = []
const deps = { db, notify: async (html) => { pings.push(html) } }
let passed = 0
let failed = 0
function check(name, cond, detail = '') {
  if (cond) { passed++; console.log(`  ✅ ${name}`) }
  else { failed++; console.log(`  ❌ ${name} ${detail}`) }
}

// A temporary site with its own key.
const tag = `TEST-${Date.now()}`
const k = newSiteKey('server')
const fk = newSiteKey('form')
const { data: site, error } = await db.from('records').insert({
  category: 'website', title: `Ingest test site <${tag}>`, status: 'active', amount: 0,
  meta: { sample: true, business: 'digital', kind: 'course', key_hash: k.hash, key_hint: k.hint, form_key_hash: fk.hash, form_key_hint: fk.hint, url: 'https://example.com' },
}).select('id').single()
if (error) { console.error('Could not create the test website:', error.message); process.exit(1) }

try {
  resetRateLimit()
  console.log('\nWebsite feed tests')

  // Plumbing helpers.
  check('bearerKey reads the header', bearerKey('Bearer abc123') === 'abc123' && bearerKey('Basic x') === null)
  check('body over 10 KB is refused (413)', !parseIngestBody('{"x":"' + 'a'.repeat(11_000) + '"}').ok)
  check('bad JSON is refused (400)', (() => { const p = parseIngestBody('{nope'); return !p.ok && p.result.status === 400 })())
  check('key format: hep_live_ + 43 chars, hint = last 4', k.key.startsWith('hep_live_') && k.key.length === 52 && k.key.endsWith(k.hint))
  check('form key format: hep_form_ + 32 chars', fk.key.startsWith('hep_form_') && fk.key.length === 41 && fk.key.endsWith(fk.hint))

  // 1. Bad key.
  let r = await handleIngest('hep_live_' + 'x'.repeat(43), { event: 'visitors', date: todayMYT(), count: 1 }, deps)
  check('bad key → 401', r.status === 401 && !r.body.ok, JSON.stringify(r))
  r = await handleIngest(null, { event: 'visitors', date: todayMYT(), count: 1 }, deps)
  check('missing key → 401', r.status === 401)

  // 2. A good sale.
  const sale = { event: 'sale', order_id: `ORD-${tag}`, amount: 49.9, product: 'Test <e-book> & more', customer_name: 'Test Buyer', email: 'Buyer@Example.com', currency: 'MYR' }
  r = await handleIngest(k.key, sale, deps)
  check('good sale → 200 with id', r.status === 200 && r.body.ok && r.body.id > 0, JSON.stringify(r))
  const saleId = r.body.id
  const { data: row } = await db.from('records').select('*').eq('id', saleId).single()
  check('sale row matches the contract',
    row && row.category === 'cash_in' && row.status === 'paid' && Number(row.amount) === 49.9 && row.due_date === todayMYT() &&
    row.meta.website_id === site.id && row.meta.order_id === sale.order_id && row.meta.source === 'website' &&
    row.meta.business === 'digital' && row.meta.customer === 'Test Buyer' && row.meta.email === 'buyer@example.com' &&
    row.title === `Ingest test site <${tag}>: Test <e-book> & more`, JSON.stringify(row))
  check('Telegram ping sent once, HTML-escaped', pings.length === 1 && pings[0].includes('💰 New sale') && pings[0].includes('&lt;e-book&gt; &amp; more') && pings[0].includes('RM 49.90'), pings[0])

  // 3. Duplicate sale.
  r = await handleIngest(k.key, sale, deps)
  check('duplicate sale → 200 {duplicate:true}, same id', r.status === 200 && r.body.duplicate === true && r.body.id === saleId, JSON.stringify(r))
  check('no second Telegram ping for the duplicate', pings.length === 1)

  // 4. Bad amounts / fields.
  for (const [label, amount] of [['negative', -5], ['over 1,000,000', 1_000_001], ['text', '49.90']]) {
    r = await handleIngest(k.key, { ...sale, order_id: `BAD-${label}-${tag}`, amount }, deps)
    check(`bad amount (${label}) → 400`, r.status === 400 && /amount/.test(r.body.error ?? ''), JSON.stringify(r))
  }
  r = await handleIngest(k.key, { ...sale, order_id: `USD-${tag}`, currency: 'USD' }, deps)
  check('non-MYR currency → 400', r.status === 400)
  r = await handleIngest(k.key, { ...sale, order_id: `EM-${tag}`, email: 'not-an-email' }, deps)
  check('bad email → 400', r.status === 400)
  r = await handleIngest(k.key, { ...sale, order_id: `BR-${tag}` }, deps, { fromBrowser: true })
  check('sale from a browser → 403', r.status === 403)
  r = await handleIngest(k.key, { event: 'refund' }, deps)
  check('unknown event → 400', r.status === 400)

  // 5. A lead.
  r = await handleIngest(k.key, { event: 'lead', name: 'Test Lead', email: 'lead@example.com', phone: '012-345 6789', message: 'Hello', interest: 'Course' }, deps, { fromBrowser: true })
  check('lead → 200 with id', r.status === 200 && r.body.ok && r.body.id > 0, JSON.stringify(r))
  const { data: lead } = await db.from('records').select('*').eq('id', r.body.id).single()
  check('lead row matches the contract',
    lead && lead.category === 'lead' && lead.status === 'new' && lead.notes === 'Hello' && lead.meta.source === `Website: Ingest test site <${tag}>` &&
    lead.meta.email === 'lead@example.com' && lead.meta.phone === '012-345 6789' && lead.meta.business === 'digital' && lead.meta.website_id === site.id, JSON.stringify(lead))
  r = await handleIngest(k.key, { event: 'lead', name: '' }, deps)
  check('lead without a name → 400', r.status === 400)

  // 6. Visitors: set, not add.
  const day = todayMYT()
  r = await handleIngest(k.key, { event: 'visitors', date: day, count: 120 }, deps)
  const tId = r.body.id
  check('visitors → 200', r.status === 200 && tId > 0, JSON.stringify(r))
  r = await handleIngest(k.key, { event: 'visitors', date: day, count: 150 }, deps)
  check('visitors again → same row', r.status === 200 && r.body.id === tId)
  const { data: tr } = await db.from('records').select('*').eq('category', 'traffic').eq('meta->>website_id', String(site.id))
  check('one traffic row, count SET to 150', tr?.length === 1 && tr[0].meta.visitors === 150 && tr[0].due_date === day && tr[0].meta.business === 'digital', JSON.stringify(tr))
  r = await handleIngest(k.key, { event: 'visitors', date: '2026-02-30', count: 1 }, deps)
  check('impossible date → 400', r.status === 400)
  r = await handleIngest(k.key, { event: 'visitors', date: day, count: 1.5 }, deps)
  check('fractional count → 400', r.status === 400)

  // last_event_at stamped, key kept.
  const { data: s1 } = await db.from('records').select('meta').eq('id', site.id).single()
  check('website meta.last_event_at stamped, key hash kept', !!s1.meta.last_event_at && s1.meta.key_hash === k.hash)

  // 7. The public FORM key: enquiries only.
  r = await handleIngest(fk.key, { ...sale, order_id: `FK-${tag}` }, deps)
  check('form key cannot send a sale → 403', r.status === 403 && /only send enquiries/i.test(r.body.error ?? ''), JSON.stringify(r))
  r = await handleIngest(fk.key, { event: 'visitors', date: day, count: 999 }, deps)
  check('form key cannot send visitors → 403', r.status === 403, JSON.stringify(r))
  const { data: tr2 } = await db.from('records').select('meta').eq('id', tId).single()
  check('…and the visitor count was not touched', tr2.meta.visitors === 150)
  r = await handleIngest(fk.key, { event: 'lead', name: 'Form Key Lead', email: 'fk@example.com' }, deps, { fromBrowser: true, ip: '203.0.113.9' })
  check('form key CAN send a lead → 200', r.status === 200 && r.body.ok && r.body.id > 0, JSON.stringify(r))

  // 8. Per-IP limit on enquiries (10 a minute; 1 already used above by this IP).
  resetRateLimit()
  let ipLast
  for (let i = 0; i < 11; i++) ipLast = await handleIngest(fk.key, { event: 'lead', name: '' }, deps, { ip: '203.0.113.10' })
  check('11th enquiry from one IP in a minute → 429', ipLast.status === 429, JSON.stringify(ipLast))
  r = await handleIngest(fk.key, { event: 'lead', name: '' }, deps, { ip: '203.0.113.11' })
  check('another IP is not blocked', r.status === 400)
  resetRateLimit()

  // 9. Replacing keys: the old ones stop working, the new ones work, and stamps keep the new hash.
  const k2 = newSiteKey('server')
  const fk2 = newSiteKey('form')
  const { data: cur } = await db.from('records').select('meta').eq('id', site.id).single()
  await db.from('records').update({ meta: { ...cur.meta, key_hash: k2.hash, key_hint: k2.hint, form_key_hash: fk2.hash, form_key_hint: fk2.hint } }).eq('id', site.id)
  r = await handleIngest(k.key, { event: 'visitors', date: day, count: 1 }, deps)
  check('old server key after Replace → 401', r.status === 401, JSON.stringify(r))
  r = await handleIngest(fk.key, { event: 'lead', name: 'Old form key' }, deps)
  check('old form key after Replace → 401', r.status === 401, JSON.stringify(r))
  r = await handleIngest(k2.key, { event: 'visitors', date: day, count: 160 }, deps)
  check('new server key works', r.status === 200 && r.body.id === tId, JSON.stringify(r))
  const { data: s2 } = await db.from('records').select('meta').eq('id', site.id).single()
  check('event stamp kept the NEW key hashes', s2.meta.key_hash === k2.hash && s2.meta.form_key_hash === fk2.hash && s2.meta.last_event_at !== s1.meta.last_event_at)

  // A site with no form key yet still gets its stamp (and keeps no form key).
  const { data: s3 } = await db.from('records').select('meta').eq('id', site.id).single()
  const { form_key_hash, form_key_hint, ...noForm } = s3.meta
  await db.from('records').update({ meta: { ...noForm, last_event_at: null } }).eq('id', site.id)
  r = await handleIngest(k2.key, { event: 'visitors', date: day, count: 161 }, deps)
  const { data: s4 } = await db.from('records').select('meta').eq('id', site.id).single()
  check('site without a form key: stamp still written', r.status === 200 && !!s4.meta.last_event_at && !s4.meta.form_key_hash, JSON.stringify(s4.meta))

  // 10. Paused site.
  await db.from('records').update({ status: 'paused' }).eq('id', site.id)
  r = await handleIngest(k2.key, { event: 'visitors', date: day, count: 1 }, deps)
  check('paused site → 403', r.status === 403 && !r.body.ok, JSON.stringify(r))

  // 11. Rate limit (121st request in a minute).
  await db.from('records').update({ status: 'active' }).eq('id', site.id)
  resetRateLimit()
  let last
  for (let i = 0; i < 121; i++) last = await handleIngest(k2.key, { event: 'nothing' }, deps)
  check('121st request in a minute → 429', last.status === 429, JSON.stringify(last))
} finally {
  // Clean up everything this test made.
  for (const cat of ['cash_in', 'lead', 'traffic']) {
    await db.from('records').delete().eq('category', cat).eq('meta->>website_id', String(site.id))
  }
  await db.from('records').delete().eq('id', site.id).eq('category', 'website')
  const { count } = await db.from('records').select('id', { count: 'exact', head: true }).eq('meta->>website_id', String(site.id))
  console.log(`\nCleaned up the temporary rows (${count ?? '?'} left).`)
}

console.log(`\n${passed} passed, ${failed} failed.\n`)
process.exit(failed ? 1 : 0)
