// scripts/seed-round2-social.mjs — Round 2 SAMPLE data for the Social Accounts hub.
//
// Run once:   node --env-file=.env scripts/seed-round2-social.mjs
// Preview:    node --env-file=.env scripts/seed-round2-social.mjs --dry   (changes nothing)
//
// Adds 6 sample social accounts (meta.sample = true) across the businesses, and
// 12 weeks of made-up weekly numbers (social_stat) for each, ending this week's
// Monday (Malaysia time). Idempotent: an account is matched by sample + platform +
// handle, a week by account + Monday, so running it again adds nothing new.
// Real (non-sample) rows are never touched. Admin → "Delete sample data" removes it all.

import { createClient } from '@supabase/supabase-js'

const url = (process.env.SUPABASE_URL ?? '').trim().replace(/\/+$/, '').replace(/\/rest\/v\d+$/i, '')
const key = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim()
if (!url || !key || /YOUR-PROJECT|placeholder/i.test(url) || /placeholder/i.test(key)) {
  console.error('\n⚠️  SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set in .env. Nothing was changed.\n')
  process.exit(1)
}
const DRY = process.argv.includes('--dry')
const db = createClient(url, key, { auth: { persistSession: false } })

// ---- dates (MYT, weeks start Monday) ----
const todayMYT = new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10)
const addDays = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 86_400_000).toISOString().slice(0, 10)
const monday = addDays(todayMYT, -((new Date(todayMYT + 'T00:00:00Z').getUTCDay() + 6) % 7))
const WEEKS = Array.from({ length: 12 }, (_, i) => addDays(monday, -7 * (11 - i)))

// ---- the sample accounts (profile links go to the platform's home page, not a real person) ----
// start = followers 11 weeks ago; gain = average new followers per week.
const ACCOUNTS = [
  { title: '@hep.digital', platform: 'Instagram', business: 'digital', status: 'active', goal: 2000, start: 980, gain: 26, url: 'https://www.instagram.com/', steps: ['business_manager', 'ad_account'], ads: 'Meta Ads: ad account made, no Pixel yet' },
  { title: '@hep.digital', platform: 'TikTok', business: 'digital', status: 'active', goal: 1500, start: 410, gain: 40, url: 'https://www.tiktok.com/', steps: ['business_center'], ads: 'TikTok Ads: not set up' },
  { title: 'HEP Digital', platform: 'YouTube', business: 'digital', status: 'active', goal: 1000, start: 180, gain: 12, url: 'https://www.youtube.com/', steps: [], ads: 'Google Ads: not set up' },
  { title: 'HEP Unit Trust', platform: 'Facebook', business: 'unit_trust', status: 'active', goal: 3000, start: 1880, gain: 20, url: 'https://www.facebook.com/', steps: ['business_manager'], ads: 'Meta Ads: not set up' },
  { title: 'HEP Wealth Planning', platform: 'LinkedIn', business: 'unit_trust', status: 'active', goal: 1000, start: 520, gain: 11, url: 'https://www.linkedin.com/', steps: [], ads: 'LinkedIn Ads: not set up' },
  { title: '@hep.store', platform: 'Instagram', business: 'store', status: 'planned', goal: 1000, start: 35, gain: 7, url: 'https://www.instagram.com/', steps: [], ads: 'Meta Ads: not set up (store not launched)' },
]

// Stable pseudo-random noise so a re-run never changes the numbers it would write.
const rand = (seed) => { const x = Math.sin(seed * 9301 + 49297) * 233280; return x - Math.floor(x) }

function weeklyNumbers(a, ai) {
  let f = a.start
  return WEEKS.map((w, i) => {
    if (i > 0) f += Math.max(0, Math.round(a.gain * (0.4 + rand(ai * 100 + i) * 1.3)))
    const posts = a.status === 'planned' ? Math.round(rand(ai * 7 + i) * 2) : 2 + Math.round(rand(ai * 13 + i) * 4)
    const reach = Math.round(f * (0.8 + rand(ai * 31 + i) * 1.8))
    const engagement = Math.round(reach * (0.03 + rand(ai * 57 + i) * 0.05))
    return { week: w, followers: f, posts, reach, engagement }
  })
}

const { data: existing, error } = await db.from('records').select('id, title, category, due_date, meta').in('category', ['social', 'social_stat'])
if (error) { console.error('Could not read records:', error.message); process.exit(1) }
const accRows = existing.filter((r) => r.category === 'social' && r.meta?.sample === true)
const statRows = existing.filter((r) => r.category === 'social_stat')

let addedAcc = 0, addedStats = 0
for (const [ai, a] of ACCOUNTS.entries()) {
  const nums = weeklyNumbers(a, ai + 1)
  const latest = nums[nums.length - 1]
  let acc = accRows.find((r) => r.title === a.title && r.meta?.platform === a.platform)
  if (!acc) {
    const row = {
      category: 'social', title: a.title, status: a.status, amount: 0, due_date: null,
      notes: a.status === 'planned' ? 'Handle reserved — goes live when the store launches.' : null,
      meta: {
        sample: true, platform: a.platform, business: a.business, url: a.url, goal: a.goal,
        followers: latest.followers, followers_week: latest.week, ads_steps: a.steps, ads_account: a.ads,
      },
    }
    if (DRY) { console.log('would add account', a.platform, a.title); acc = { id: -1 - ai, meta: row.meta } }
    else {
      const { data, error: e } = await db.from('records').insert(row).select('id, meta').single()
      if (e) { console.error('Could not add', a.title, e.message); continue }
      acc = data
    }
    addedAcc++
  }
  const have = new Set(statRows.filter((s) => Number(s.meta?.social_id) === acc.id).map((s) => s.due_date))
  const toAdd = nums.filter((n) => !have.has(n.week)).map((n) => ({
    category: 'social_stat', title: `${a.platform} ${a.title} ${n.week}`, status: 'logged', amount: 0, due_date: n.week,
    meta: { sample: true, social_id: acc.id, followers: n.followers, posts: n.posts, reach: n.reach, engagement: n.engagement, business: a.business },
  }))
  if (toAdd.length) {
    if (DRY) console.log(`would add ${toAdd.length} weeks for`, a.platform, a.title)
    else {
      const { error: e } = await db.from('records').insert(toAdd)
      if (e) { console.error('Could not add weeks for', a.title, e.message); continue }
    }
    addedStats += toAdd.length
  }
}

console.log(`${DRY ? '[dry run] ' : ''}Social sample data: ${addedAcc} account(s) and ${addedStats} weekly row(s) added (weeks ${WEEKS[0]} → ${monday}).`)
