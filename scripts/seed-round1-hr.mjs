// scripts/seed-round1-hr.mjs — sample data for the HR tabs (Leave, Attendance,
// Claims, Hiring), built from the staff rows already in your database.
//
//   node --env-file=.env scripts/seed-round1-hr.mjs
//
// Safe to run again: every row carries meta.sample = true plus a seed_key, and a
// key that already exists is skipped. Admin → "Delete sample data" removes them.
// Seeded claims never create Cash Out rows.

import { createClient } from '@supabase/supabase-js'

const url = (process.env.SUPABASE_URL ?? '').trim().replace(/\/+$/, '').replace(/\/rest\/v\d+$/i, '')
const key = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim()
if (!url || !key || /YOUR-PROJECT|placeholder/i.test(url)) {
  console.error('⚠️  SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set in .env. Nothing was added.')
  process.exit(1)
}
const sb = createClient(url, key, { auth: { persistSession: false } })
const BATCH = 'hep-hr-round1'

// ---------- dates (Malaysia time) ----------
const today = new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10)
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
const dow = iso => new Date(iso + 'T00:00:00Z').getUTCDay()
const isWork = iso => dow(iso) >= 1 && dow(iso) <= 5
const monday = addDays(today, -((dow(today) + 6) % 7))
const nextMon = addDays(monday, 7)
const workBetween = (a, b) => { let n = 0; for (let d = a; d <= b; d = addDays(d, 1)) if (isWork(d)) n++; return n }
const lastWorkdays = n => { const out = []; for (let d = addDays(today, -1); out.length < n; d = addDays(d, -1)) if (isWork(d)) out.unshift(d); return out }
const mins = t => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
const hhmm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

// ---------- what's already there ----------
const { data: staffRows, error: staffErr } = await sb.from('records').select('id, title, status, meta').eq('category', 'staff').order('id')
if (staffErr) { console.error('Could not read staff:', staffErr.message); process.exit(1) }
const team = (staffRows ?? []).filter(s => s.status !== 'resigned')
if (team.length < 2) {
  console.error('Add at least 2 staff members first (Staff tab), then run this again.')
  process.exit(1)
}
const pick = i => team[i % team.length]
const { data: existing } = await sb.from('records').select('id, category, meta').eq('meta->>sample_batch', BATCH)
const have = new Map((existing ?? []).map(r => [r.meta?.seed_key, r]))

const { data: setting } = await sb.from('records').select('meta').eq('category', 'setting').eq('title', 'hr').maybeSingle()
const start = typeof setting?.meta?.start_time === 'string' ? setting.meta.start_time : '09:00'
const grace = Number.isFinite(Number(setting?.meta?.grace_min)) ? Number(setting.meta.grace_min) : 10

const tag = seed_key => ({ sample: true, sample_batch: BATCH, seed_key })
let added = 0, skipped = 0
async function put(seedKey, row) {
  if (have.has(seedKey)) { skipped++; return have.get(seedKey) }
  const { data, error } = await sb.from('records').insert({ amount: 0, ...row, meta: { ...row.meta, ...tag(seedKey) } }).select('id, category, meta').single()
  if (error) { console.error(`  ✗ ${seedKey}: ${error.message}`); return null }
  added++
  have.set(seedKey, data)
  return data
}

// ---------- leave: 2 pending, 1 approved next week, 1 rejected ----------
const leave = (s, type, from, to, status, reason, half = false) => ({
  category: 'leave', title: s.title, status, due_date: from, notes: reason,
  meta: {
    staff_id: s.id, username: s.meta?.username ?? null, type, end_date: to, days: half ? 0.5 : workBetween(from, to),
    ...(half ? { half_day: true } : {}), ...(status !== 'pending' ? { decided_by: 'Admin', decided_on: today } : {}),
  },
})
await put('leave-pending-annual', leave(pick(1), 'Annual', addDays(nextMon, 7), addDays(nextMon, 9), 'pending', 'Family trip to Langkawi'))
await put('leave-pending-half', leave(pick(2), 'Annual', addDays(nextMon, 4), addDays(nextMon, 4), 'pending', "Son's school concert in the afternoon", true))
const approvedKey = 'leave-approved-nextweek'
const hadApproved = have.has(approvedKey)
const approved = await put(approvedKey, leave(pick(0), 'Annual', nextMon, addDays(nextMon, 2), 'approved', 'Balik kampung'))
// Approved Annual leave lowers that person's days left (once, when first added).
if (approved && !hadApproved) {
  const s = pick(0)
  const left = Number(s.meta?.leave_left)
  if (Number.isFinite(left)) await sb.from('records').update({ meta: { ...s.meta, leave_left: left - 3 } }).eq('id', s.id)
}
await put('leave-rejected', leave(pick(3), 'Unpaid', addDays(monday, -7), addDays(monday, -6), 'rejected', 'Personal matters'))

// ---------- attendance: last 5 working days (+ today on a working day) ----------
const present = team.filter(s => s.status === 'active' || s.status === 'probation')
const days = [...lastWorkdays(5), ...(isWork(today) ? [today] : [])]
// Minutes after 08:40 each person usually arrives; a few late days sprinkled in.
const lateOn = new Set(['1:1', '2:3', '3:0', '0:4', '4:2', '1:5'])
for (const [di, d] of days.entries()) {
  for (const [si, s] of present.entries()) {
    const late = lateOn.has(`${si % 5}:${di}`)
    const inM = mins(start) - 20 + ((si * 7 + di * 3) % 25) + (late ? 25 + ((si + di) % 4) * 6 : 0)
    const inT = hhmm(inM)
    const diff = mins(inT) - mins(start)
    const isLate = diff > grace
    const isToday = d === today
    const outM = mins('18:00') + ((si * 5 + di) % 40)
    await put(`att-${s.id}-${d}`, {
      category: 'attendance', title: s.title, status: isToday ? 'in' : 'done', due_date: d,
      meta: {
        staff_id: s.id, username: s.meta?.username ?? null, in: inT, late: isLate, late_min: isLate ? diff : 0,
        ...(isToday ? {} : { out: hhmm(outM), hours: Math.round(((outM - inM) / 60) * 100) / 100 }),
      },
    })
  }
}

// ---------- claims: 2 pending, 1 approved, 1 paid (no receipts, no Cash Out rows) ----------
const claim = (s, title, type, amount, date, status, business, notes) => ({
  category: 'claim', title, status, amount, due_date: date, notes,
  meta: {
    claim_type: type, username: s.meta?.username ?? null, staff_name: s.title, staff_id: s.id, business,
    ...(status !== 'pending' ? { decided_by: 'Admin', decided_on: today } : {}), ...(status === 'paid' ? { paid_on: today } : {}),
  },
})
await put('claim-pending-grab', claim(pick(1), 'Grab to client meeting in Bangsar', 'Travel', 38.5, addDays(today, -2), 'pending', 'unit_trust', 'Return trip'))
await put('claim-pending-lunch', claim(pick(2), 'Lunch with influencer team', 'Meals', 86, addDays(today, -4), 'pending', 'digital', null))
await put('claim-approved-parking', claim(pick(0), 'Parking & toll — supplier visit', 'Parking/Toll', 24.6, addDays(today, -6), 'approved', 'store', null))
await put('claim-paid-mileage', claim(pick(4), 'Mileage — Shah Alam deliveries (160 km)', 'Mileage', 112.4, addDays(today, -12), 'paid', 'store', 'RM0.70/km'))

// ---------- hiring: 2 jobs, 5 candidates ----------
const job1 = await put('job-sales', {
  category: 'job', title: 'Unit Trust Consultant', status: 'open',
  notes: 'FIMM-registered preferred. Commission + basic.', meta: { department: 'Sales', openings: 2, business: 'unit_trust' },
})
const job2 = await put('job-content', {
  category: 'job', title: 'Content Creator', status: 'open',
  notes: 'TikTok + Instagram Reels, Bahasa & English.', meta: { department: 'Marketing', openings: 1, business: 'digital' },
})
const cand = (job, name, status, extra) => ({
  category: 'candidate', title: name, status, due_date: extra.next ?? null, notes: extra.notes ?? null,
  meta: { job_id: job?.id ?? null, email: extra.email, phone: extra.phone, source: extra.source },
})
await put('cand-1', cand(job1, 'Farah Nadia Ismail', 'applied', { email: 'farah.nadia@example.com', phone: '012-555 2001', source: 'JobStreet', next: addDays(today, 2) }))
await put('cand-2', cand(job1, 'Daniel Ong', 'interview', { email: 'daniel.ong@example.com', phone: '017-555 2002', source: 'Referral', next: addDays(today, 3), notes: 'Has 2 years at a bank branch.' }))
await put('cand-3', cand(job1, 'Siti Hajar Mokhtar', 'rejected', { email: 'sitihajar@example.com', phone: '019-555 2003', source: 'LinkedIn', notes: 'Looking for full remote.' }))
await put('cand-4', cand(job2, 'Lim Jia Hui', 'screening', { email: 'jiahui.lim@example.com', phone: '011-555 2004', source: 'Instagram', next: addDays(today, 1), notes: 'Strong portfolio of Reels.' }))
await put('cand-5', cand(job2, 'Muhammad Irfan', 'offer', { email: 'irfan.m@example.com', phone: '013-555 2005', source: 'Walk-in', next: addDays(today, 5), notes: 'Offer sent — waiting for signature.' }))

console.log(`✅ HR sample data: ${added} added, ${skipped} already there.`)
if (!isWork(today)) console.log(`   (Today ${today} is a weekend, so there is no attendance for today.)`)
