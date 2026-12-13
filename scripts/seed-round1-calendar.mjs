// scripts/seed-round1-calendar.mjs — sample appointments + reminders for the new
// Calendar, Appointments and Reminders tabs.
//
//   node --env-file=.env scripts/seed-round1-calendar.mjs
//
// Safe to run twice: a category is skipped if it already has sample rows.
// Every row carries meta.sample = true (Admin → "Delete sample data" removes them all).
// Sample appointments never email customers (the reminder cron skips sample rows for email).

import { createClient } from '@supabase/supabase-js'

const url = (process.env.SUPABASE_URL ?? '').trim().replace(/\/+$/, '').replace(/\/rest\/v\d+$/i, '')
const key = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim()
if (!url || !key || /YOUR-PROJECT|placeholder/i.test(url)) {
  console.error('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set. Nothing was added.')
  process.exit(1)
}
const db = createClient(url, key, { auth: { persistSession: false } })

// ---- Malaysia-time helpers ----
const MYT = 8 * 3_600_000
const nowMYT = new Date(Date.now() + MYT)
const today = nowMYT.toISOString().slice(0, 10)
const day = (n) => new Date(Date.parse(today + 'T00:00:00Z') + n * 86_400_000).toISOString().slice(0, 10)
const hhmm = (mins) => {
  const m = Math.max(0, Math.min(mins, 23 * 60 + 30))
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}
const nowMins = nowMYT.getUTCHours() * 60 + nowMYT.getUTCMinutes()
const roundUp = (m) => Math.ceil(m / 30) * 30
const laterToday = hhmm(roundUp(nowMins + 120))          // ~2 hours from now (capped at 23:30)
const earlierToday = hhmm(Math.max(0, roundUp(nowMins - 180))) // ~3 hours ago
const reminderLater = hhmm(roundUp(nowMins + 180))

async function hasSamples(category) {
  const { count, error } = await db.from('records').select('id', { count: 'exact', head: true })
    .eq('category', category).eq('meta->>sample', 'true')
  if (error) throw new Error(`Could not check ${category}: ${error.message}`)
  return (count ?? 0) > 0
}

const appt = (title, date, time, status, meta) => ({
  category: 'appointment', title, status, amount: 0, due_date: date,
  meta: { sample: true, time, duration_min: 60, ...meta },
})

const appointments = [
  appt('Portfolio review — Aisyah Rahman', day(0), laterToday, 'scheduled', {
    business: 'unit_trust', customer: 'Aisyah Rahman', customer_email: 'aisyah.rahman@example.com', customer_phone: '012-345 6789',
    location: 'Office, Mont Kiara', owner: 'admin',
  }),
  appt('Supplier meeting — Lim Hardware Sdn Bhd', day(0), earlierToday, 'done', {
    business: 'store', customer: 'Mr Lim Wei Jie', customer_phone: '016-220 4411', location: 'Lim Hardware, Puchong', duration_min: 45,
  }),
  appt('Course demo call — Nur Iman', day(1), '11:00', 'scheduled', {
    business: 'digital', customer: 'Nur Iman Zulkifli', customer_email: 'nur.iman@example.com', customer_phone: '011-2345 6780',
    location: 'Google Meet', duration_min: 30,
  }),
  appt('Retirement plan review — Encik Hafiz', day(3), '15:00', 'scheduled', {
    business: 'unit_trust', customer: 'Hafiz bin Osman', customer_email: 'hafiz.osman@example.com', customer_phone: '013-998 1122',
    location: 'Starbucks, Bangsar Village',
  }),
  appt('Supplier meeting — Kedai Runcit Ah Seng', day(6), '10:30', 'scheduled', {
    business: 'store', customer: 'Tan Ah Seng', customer_phone: '012-778 9900', location: 'Store, Seri Kembangan',
  }),
  appt('Course demo call — Priya Nair', day(10), '20:30', 'scheduled', {
    business: 'digital', customer: 'Priya Nair', customer_email: 'priya.nair@example.com', location: 'Zoom', duration_min: 30,
  }),
  appt('New investor intro — Siti Hajar', day(-3), '14:00', 'no-show', {
    business: 'unit_trust', customer: 'Siti Hajar Ismail', customer_phone: '019-345 2210', location: 'Phone call', duration_min: 30,
  }),
  appt('Course onboarding — Daniel Wong', day(-6), '10:00', 'done', {
    business: 'digital', customer: 'Daniel Wong', customer_email: 'daniel.wong@example.com', location: 'Google Meet', duration_min: 45,
  }),
]

const rem = (title, date, time, meta, status = 'pending') => ({
  category: 'reminder', title, status, amount: 0, due_date: date,
  meta: { sample: true, time, repeat: 'none', for: 'me', ...meta },
})

// The next 15th on or after today (for the monthly SOCSO/EPF reminder).
const d = Number(today.slice(8, 10))
const next15 = d <= 15 ? today.slice(0, 8) + '15'
  : new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 15)).toISOString().slice(0, 10)

const reminders = [
  rem('Follow up Encik Hafiz on his top-up form', day(-1), '10:00', { link: '/appointments' }),
  rem('Call Lim Hardware about the restock delivery', day(0), reminderLater, { for: 'all' }),
  rem('Pay SOCSO/EPF by 15th', next15, '09:00', { repeat: 'monthly', link: '/payroll', anchor_day: 15 }),
  rem('Renew the SSM business registration', day(5), '09:30', { link: '/documents' }),
  rem('Prepare slides for the weekly team meeting', day(2), '16:00', { for: 'all' }),
]

async function seed(category, rows) {
  if (await hasSamples(category)) {
    console.log(`• ${category}: sample rows already there — skipped.`)
    return
  }
  const { error } = await db.from('records').insert(rows)
  if (error) throw new Error(`Could not add ${category} rows: ${error.message}`)
  console.log(`✓ ${category}: added ${rows.length} sample rows.`)
}

try {
  await seed('appointment', appointments)
  await seed('reminder', reminders)
  console.log('Done.')
} catch (e) {
  console.error('✗', e.message)
  process.exit(1)
}
