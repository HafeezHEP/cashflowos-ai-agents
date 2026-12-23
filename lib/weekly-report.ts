import 'server-only'
import { supabase } from './supabase'
import { addDays, dayLabel, isTime, mytInstant, nowTimeMYT, startOfWeek, timeLabel, todayMYT } from './calendar'
import { esc } from './brief'
import { getSettings } from './settings'
import { BUSINESS_KEYS, isBusinessKey } from './business-names'

// Monday 9 AM (Malaysia) weekly report to the owner's Telegram, sent once a week from
// the 5-minute reminders job (app/api/cron-reminders). Covers last Monday–Sunday:
// money & orders (vs the week before), top 3 products, shop visitors and new leads
// per business, and reminders/appointments for the coming 7 days.
// Sent-once guard: records row category 'setting', title 'weekly_report', meta.last_week.

const SETTING_TITLE = 'weekly_report'

type Row = { id: number; title: string; amount: number | null; status: string; due_date: string | null; created_at: string; meta: Record<string, any> | null }

const rm = (n: number) => 'RM' + (Math.round(n * 100) / 100).toLocaleString('en-MY', { maximumFractionDigits: 2 })
const iso = (d: string) => new Date(mytInstant(d)).toISOString()

/** Up/down arrow comparing this week with last week. */
function trend(now: number, before: number, money = false) {
  if (now === before) return ' (same as last week)'
  const diff = now - before
  const fmt = money ? rm(Math.abs(diff)) : String(Math.abs(diff))
  return diff > 0 ? ` (⬆️ ${fmt} vs last week)` : ` (⬇️ ${fmt} vs last week)`
}

async function rows(category: string, from: string, to: string, extra?: (q: any) => any) {
  let q = supabase.from('records').select('id, title, amount, status, due_date, created_at, meta')
    .eq('category', category).gte('created_at', iso(from)).lt('created_at', iso(to)).limit(2000)
  if (extra) q = extra(q)
  const { data, error } = await q
  if (error) throw new Error(`${category}: ${error.message}`)
  return (data ?? []) as Row[]
}

/** Builds the report text (Telegram HTML) for the week before `monday`. */
export async function buildWeeklyReport(monday = startOfWeek(todayMYT())): Promise<string> {
  const from = addDays(monday, -7), prevFrom = addDays(monday, -14)
  const { businessNames } = await getSettings()
  const bizName = (k: unknown) => (isBusinessKey(k) ? businessNames[k] : 'General')

  const paid = (q: any) => q.eq('status', 'paid')
  const [orders, prevOrders, traffic, prevTraffic, leads, prevLeads, rems, appts] = await Promise.all([
    rows('shop_order', from, monday, paid),
    rows('shop_order', prevFrom, from, paid),
    rows('traffic', from, monday),
    rows('traffic', prevFrom, from),
    rows('lead', from, monday),
    rows('lead', prevFrom, from),
    supabase.from('records').select('id, title, amount, status, due_date, created_at, meta').eq('category', 'reminder')
      .eq('status', 'pending').gte('due_date', monday).lte('due_date', addDays(monday, 6)).order('due_date').limit(50),
    supabase.from('records').select('id, title, amount, status, due_date, created_at, meta').eq('category', 'appointment')
      .eq('status', 'scheduled').gte('due_date', monday).lte('due_date', addDays(monday, 6)).order('due_date').limit(50),
  ])

  const money = orders.reduce((s, o) => s + Number(o.amount || 0), 0)
  const prevMoney = prevOrders.reduce((s, o) => s + Number(o.amount || 0), 0)
  const paidCount = orders.filter(o => Number(o.amount || 0) > 0).length
  const freeCount = orders.length - paidCount

  const L: string[] = []
  L.push(`📊 <b>Weekly report</b>`)
  L.push(`<i>${esc(dayLabel(from))} – ${esc(dayLabel(addDays(monday, -1)))}</i>`)

  // Money & orders
  L.push('', '💰 <b>Money & orders</b>')
  L.push(`Money in: <b>${rm(money)}</b>${trend(money, prevMoney, true)}`)
  L.push(`Orders: <b>${orders.length}</b> (${paidCount} paid, ${freeCount} free)${trend(orders.length, prevOrders.length)}`)

  // Best sellers
  L.push('', '🏆 <b>Best sellers</b>')
  const byProduct = new Map<string, { n: number; money: number }>()
  for (const o of orders) {
    const k = o.title || 'Unknown product'
    const v = byProduct.get(k) ?? { n: 0, money: 0 }
    v.n++; v.money += Number(o.amount || 0)
    byProduct.set(k, v)
  }
  const top = [...byProduct.entries()].sort((a, b) => b[1].n - a[1].n || b[1].money - a[1].money).slice(0, 3)
  if (!top.length) L.push('No orders this week.')
  top.forEach(([t, v], i) => L.push(`${i + 1}. ${esc(t, 60)} — ${v.n}×${v.money ? ' · ' + rm(v.money) : ' (free)'}`))

  // Visitors & leads, per business
  L.push('', '👀 <b>Visitors & leads</b>')
  const sum = (rs: Row[], k?: string) => rs.filter(r => !k || r.meta?.business === k).reduce((s, r) => s + Number(r.meta?.visitors || 0), 0)
  const visits = sum(traffic)
  L.push(`Shop visitors: <b>${visits}</b>${trend(visits, sum(prevTraffic))}`)
  L.push(`New leads: <b>${leads.length}</b>${trend(leads.length, prevLeads.length)}`)
  const keys = [...BUSINESS_KEYS, null] as (string | null)[]
  for (const k of keys) {
    const ls = leads.filter(l => (isBusinessKey(l.meta?.business) ? l.meta!.business : null) === k)
    if (!ls.length) continue
    const sources = new Map<string, number>()
    for (const l of ls) { const s = String(l.meta?.source || 'Other'); sources.set(s, (sources.get(s) ?? 0) + 1) }
    const src = [...sources.entries()].sort((a, b) => b[1] - a[1]).map(([s, n]) => `${esc(s, 40)} ${n}`).join(', ')
    L.push(`• ${esc(bizName(k))}: ${ls.length} (${src})`)
  }

  // Coming up this week
  L.push('', '🗓 <b>This week</b>')
  const upcoming = [
    ...((appts.data ?? []) as Row[]).map(r => ({ d: r.due_date as string, t: r.meta?.time, label: '📅 ' + r.title })),
    ...((rems.data ?? []) as Row[]).map(r => ({ d: r.due_date as string, t: r.meta?.time, label: '⏰ ' + r.title })),
  ].sort((a, b) => (a.d + (a.t || '')).localeCompare(b.d + (b.t || '')))
  if (!upcoming.length) L.push('Nothing booked.')
  for (const u of upcoming.slice(0, 15)) {
    L.push(`${esc(dayLabel(u.d))}${isTime(u.t) ? ' ' + timeLabel(u.t) : ''} · ${esc(u.label, 70)}`)
  }
  if (upcoming.length > 15) L.push(`…and ${upcoming.length - 15} more in the Calendar`)

  return L.join('\n')
}

/** Sends the report once, on Monday from 9 AM Malaysia time. Returns a short status. */
export async function weeklyReport(opts: {
  owner: string
  telegramReady: boolean
  send: (chat: string, text: string) => Promise<boolean>
}): Promise<string> {
  const today = todayMYT()
  const week = startOfWeek(today)
  if (today !== week) return 'not Monday'
  if (nowTimeMYT() < '09:00') return 'before 9 AM'

  const { data: setting, error: readErr } = await supabase.from('records').select('id, meta')
    .eq('category', 'setting').eq('title', SETTING_TITLE).maybeSingle<{ id: number; meta: Record<string, any> | null }>()
  if (readErr) return 'could not read settings'
  if (setting?.meta?.last_week === week) return 'already sent'
  if (!opts.telegramReady) return 'telegram not set up'

  // Build first, so a data error never burns this week's send.
  let text: string
  try { text = await buildWeeklyReport(week) } catch (e) { console.error('[WEEKLY] build failed:', e); return 'build failed' }

  // Claim the week before sending: only the run that flips last_week sends.
  if (setting) {
    const { data: claimed, error } = await supabase.from('records')
      .update({ meta: { ...(setting.meta ?? {}), last_week: week } })
      .eq('id', setting.id).eq('category', 'setting')
      .or(`meta->>last_week.is.null,meta->>last_week.neq.${week}`)
      .select('id')
    if (error) return 'could not save'
    if (!claimed?.length) return 'already sent'
  } else {
    const { error } = await supabase.from('records')
      .insert({ category: 'setting', title: SETTING_TITLE, status: 'active', amount: 0, meta: { last_week: week } })
    if (error) return error.code === '23505' ? 'already sent' : 'could not save'
  }

  return (await opts.send(opts.owner, text)) ? 'sent' : 'failed'
}
