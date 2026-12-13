import 'server-only'
import { supabase, supabaseConfigured } from './supabase'
import type { Rec } from './records'
import { addDays, dayLabel, nowTimeMYT, startOfWeek, todayMYT } from './calendar'
import { esc } from './brief'
import { SOCIAL_PLATFORMS } from './forms/social'

// Social Accounts hub: shared logic for the /social page, its server actions, the
// Jarvis bot tool (log_social_followers) and the Monday Telegram nudge (cron-reminders).
//
// Data (see the Round 2 brief):
//   social       one row per account: title = handle/page, meta.platform, meta.url,
//                meta.business, meta.followers (latest), meta.goal, meta.ads_steps[],
//                status active|planned|paused.
//   social_stat  one row per account per week: due_date = that week's Monday (MYT),
//                meta.social_id, meta.followers, meta.posts, meta.reach, meta.engagement.
// There is no live API link yet: the owner types the numbers once a week (form or
// Telegram). When ads start, an API sync can write the same social_stat rows.

export { SOCIAL_PLATFORMS }

/** Brand colour per platform (chips and chart lines). Text always stays in the ink colours. */
export const PLATFORM_COLORS: Record<string, string> = {
  Facebook: '#1877F2',
  Instagram: '#D62976',
  TikTok: '#111111',
  YouTube: '#E00000',
  LinkedIn: '#0A66C2',
  'Google Business': '#1E8E3E',
}
export const platformColor = (p: unknown) => PLATFORM_COLORS[String(p)] ?? '#646A73'

/** Words the owner might type for each platform ("IG 1250, TikTok 830"). Lower case. */
const ALIASES: Record<string, string[]> = {
  Facebook: ['facebook', 'fb', 'meta'],
  Instagram: ['instagram', 'ig', 'insta'],
  TikTok: ['tiktok', 'tik', 'tt'],
  YouTube: ['youtube', 'yt'],
  LinkedIn: ['linkedin', 'li'],
  'Google Business': ['google', 'gbp', 'gmb', 'business profile'],
}

// ---------- Ads readiness (static checklist; ticks live in the account's meta.ads_steps) ----------
export type AdsStep = { key: string; label: string; hint: string }
export type AdsGroup = { key: string; name: string; platforms: string[]; steps: AdsStep[] }

export const ADS_GROUPS: AdsGroup[] = [
  {
    key: 'meta', name: 'Meta (Facebook + Instagram)', platforms: ['Facebook', 'Instagram'],
    steps: [
      { key: 'business_manager', label: 'Meta Business Manager', hint: 'business.facebook.com — owns your pages and ad accounts.' },
      { key: 'ad_account', label: 'Ad account', hint: 'Created inside Business Manager, currency MYR.' },
      { key: 'pixel', label: 'Pixel on the website', hint: 'Counts visits and sales from your ads.' },
      { key: 'payment', label: 'Payment method', hint: 'A card or prepaid funds on the ad account.' },
    ],
  },
  {
    key: 'tiktok', name: 'TikTok', platforms: ['TikTok'],
    steps: [
      { key: 'business_center', label: 'TikTok Business Center', hint: 'business.tiktok.com — holds your ad accounts.' },
      { key: 'ads_account', label: 'TikTok Ads account', hint: 'Ads Manager account linked to the Business Center.' },
      { key: 'pixel', label: 'TikTok Pixel on the website', hint: 'Tracks visits and sales from TikTok ads.' },
    ],
  },
  {
    key: 'google', name: 'Google (Search, YouTube, Business Profile)', platforms: ['YouTube', 'Google Business'],
    steps: [
      { key: 'ads_account', label: 'Google Ads account', hint: 'ads.google.com — one account can run Search and YouTube ads.' },
      { key: 'analytics', label: 'Google Analytics on the website', hint: 'Shows where visitors come from.' },
      { key: 'youtube_linked', label: 'YouTube channel linked to Google Ads', hint: 'Needed to run video ads and see their results.' },
    ],
  },
  {
    key: 'linkedin', name: 'LinkedIn', platforms: ['LinkedIn'],
    steps: [
      { key: 'campaign_manager', label: 'LinkedIn Campaign Manager', hint: 'linkedin.com/campaignmanager — linked to your company page.' },
    ],
  },
]
export const adsGroupOf = (platform: unknown) => ADS_GROUPS.find(g => g.platforms.includes(String(platform)))
/** The ticked step keys of an account (only ones that belong to its platform). */
export function adsTicks(r: Pick<Rec, 'meta'>): string[] {
  const g = adsGroupOf(r.meta?.platform)
  const raw: unknown[] = Array.isArray(r.meta?.ads_steps) ? r.meta.ads_steps : []
  return g ? g.steps.map(s => s.key).filter(k => raw.includes(k)) : []
}

// ---------- weeks ----------
/** This week's Monday in Malaysia time (weeks start on Monday). */
export const thisWeekMonday = () => startOfWeek(todayMYT())
/** The last `n` Mondays, oldest first, ending with `last` (default this week). */
export const lastMondays = (n: number, last = thisWeekMonday()) =>
  Array.from({ length: n }, (_, i) => addDays(last, -7 * (n - 1 - i)))

/** A number as "1,250" (or '—'). */
export const fmtNum = (n: unknown) => {
  if (n === null || n === undefined || n === '' || !Number.isFinite(Number(n))) return '—'
  return Number(n).toLocaleString('en-MY')
}

/** Followers per week (Monday → followers) for one account, from its social_stat rows. */
export function followerSeries(accountId: number, stats: Rec[]): Map<string, number> {
  const out = new Map<string, number>()
  for (const s of stats) {
    if (Number(s.meta?.social_id) !== accountId || !s.due_date) continue
    const f = Number(s.meta?.followers)
    if (Number.isFinite(f)) out.set(s.due_date, f)
  }
  return out
}

/**
 * Latest followers and growth for one account. "Now" is the newest weekly number
 * (or meta.followers if there are no weekly numbers); growth compares it with the
 * week before and with 4 weeks before that week. null = not enough data.
 */
export function growthOf(account: Rec, series: Map<string, number>) {
  const weeks = [...series.keys()].sort()
  const latestWeek = weeks[weeks.length - 1] ?? null
  const metaF = Number(account.meta?.followers)
  const now = latestWeek ? series.get(latestWeek)! : Number.isFinite(metaF) ? metaF : null
  const at = (d: number) => (latestWeek ? series.get(addDays(latestWeek, -7 * d)) ?? null : null)
  const w1 = at(1)
  const w4 = at(4)
  const diff = (b: number | null) =>
    now === null || b === null ? null : { n: now - b, pct: b > 0 ? Math.round(((now - b) / b) * 1000) / 10 : null }
  return { now, latestWeek, vsWeek: diff(w1), vs4: diff(w4) }
}

// ---------- the one place weekly numbers are written (form + bot) ----------
export type WeekEntry = {
  id: number
  followers: number
  posts?: number | null
  reach?: number | null
  engagement?: number | null
}
export type WeekSaveResult = {
  ok: boolean
  week: string
  saved: { id: number; title: string; platform: string; followers: number }[]
  problems: string[]
}

const MAX_COUNT = 2_000_000_000
const okCount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= MAX_COUNT
type Row = { id: number; title: string; status: string; due_date: string | null; meta: Record<string, any> | null }

/**
 * Save this week's numbers for some accounts: upsert one social_stat row per account
 * for the week's Monday (MYT) and update the account's meta.followers.
 * A blank posts/reach/engagement keeps what was already saved for that week.
 * Callers check permissions first (the /social action needs edit on 'social';
 * the bot is only reachable by allowlisted owners).
 */
export async function saveWeeklyNumbers(entries: WeekEntry[], week = thisWeekMonday()): Promise<WeekSaveResult> {
  const res: WeekSaveResult = { ok: false, week, saved: [], problems: [] }
  if (!supabaseConfigured) { res.problems.push('The database is not set up yet.'); return res }

  const clean = entries.filter(e => {
    if (!Number.isInteger(e.id) || e.id <= 0) return false
    if (!okCount(e.followers)) { res.problems.push(`Followers must be a number of 0 or more (account #${e.id}).`); return false }
    return true
  })
  if (!clean.length) { if (!res.problems.length) res.problems.push('No numbers to save.'); return res }

  const ids = [...new Set(clean.map(e => e.id))]
  const [{ data: accs, error: aErr }, { data: stats, error: sErr }] = await Promise.all([
    supabase.from('records').select('id, title, status, due_date, meta').eq('category', 'social').in('id', ids),
    supabase.from('records').select('id, title, status, due_date, meta').eq('category', 'social_stat').eq('due_date', week),
  ])
  if (aErr || sErr) { res.problems.push('Could not read the accounts — try again.'); return res }
  const accById = new Map(((accs ?? []) as Row[]).map(a => [a.id, a]))
  const statByAcc = new Map(((stats ?? []) as Row[]).map(s => [Number(s.meta?.social_id), s]))

  for (const e of clean) {
    const acc = accById.get(e.id)
    if (!acc) { res.problems.push(`Account #${e.id} was not found.`); continue }
    const am = acc.meta ?? {}
    const platform = String(am.platform ?? '')
    const old = statByAcc.get(e.id)
    const keep = (k: 'posts' | 'reach' | 'engagement') => {
      const v = e[k]
      if (v === null || v === undefined) return old?.meta?.[k] ?? null
      return okCount(v) ? Math.round(v) : old?.meta?.[k] ?? null
    }
    const meta: Record<string, unknown> = {
      ...(old?.meta ?? {}),
      social_id: acc.id,
      followers: Math.round(e.followers),
      posts: keep('posts'),
      reach: keep('reach'),
      engagement: keep('engagement'),
      business: am.business ?? null,
    }
    if (am.sample === true) meta.sample = true
    const title = `${platform} ${acc.title} ${week}`.trim().slice(0, 200)

    let write = old
      ? await supabase.from('records').update({ title, meta }).eq('id', old.id).eq('category', 'social_stat')
      : await supabase.from('records').insert({ category: 'social_stat', title, status: 'logged', amount: 0, due_date: week, meta })
    // Another save (form or bot) created this week's row a moment ago: the unique index
    // on (meta->>'social_id', due_date) refused our insert, so update that row instead.
    if (!old && write.error?.code === '23505') {
      const { data: raced } = await supabase.from('records').select('id, meta')
        .eq('category', 'social_stat').eq('due_date', week).eq('meta->>social_id', String(acc.id))
        .limit(1).maybeSingle<{ id: number; meta: Record<string, any> | null }>()
      if (raced) {
        write = await supabase.from('records').update({ title, meta: { ...(raced.meta ?? {}), ...meta } })
          .eq('id', raced.id).eq('category', 'social_stat')
      }
    }
    if (write.error) { res.problems.push(`Could not save ${acc.title}.`); continue }

    // The account card always shows the newest number. (Only move it forward for the
    // newest week, so fixing an old week never overwrites a newer count.)
    const newer = typeof am.followers_week === 'string' && am.followers_week > week
    if (!newer) {
      await supabase.from('records').update({ meta: { ...am, followers: Math.round(e.followers), followers_week: week } })
        .eq('id', acc.id).eq('category', 'social')
    }
    res.saved.push({ id: acc.id, title: acc.title, platform, followers: Math.round(e.followers) })
  }
  res.ok = res.saved.length > 0
  return res
}

// ---------- matching what the owner typed to an account (bot) ----------
export type MatchResult =
  | { status: 'ok'; account: Rec }
  | { status: 'ambiguous'; candidates: { id: number; name: string; platform: string; business: string | null }[] }
  | { status: 'not_found' }

const norm = (s: unknown) => String(s ?? '').toLowerCase().replace(/[@#]/g, '').replace(/\s+/g, ' ').trim()

/**
 * Find the active account the owner means by "IG", "tiktok", "@hep.digital",
 * "unit trust facebook"… Platform words narrow by platform; other words must
 * appear in the handle or the business key. Several hits = ambiguous (ask).
 */
export function matchAccount(query: string, accounts: Rec[]): MatchResult {
  const live = accounts.filter(a => a.category === 'social' && a.status === 'active')
  const q = norm(query)
  if (!q) return { status: 'not_found' }
  const words = q.split(/[\s,]+/).filter(Boolean)
  const platforms = new Set<string>()
  const rest: string[] = []
  for (const w of words) {
    const p = Object.keys(ALIASES).find(k => ALIASES[k].includes(w))
    if (p) platforms.add(p)
    else rest.push(w)
  }
  const hay = (a: Rec) => norm(`${a.title} ${a.meta?.business ?? ''} ${String(a.meta?.business ?? '').replace('_', ' ')} ${a.meta?.url ?? ''}`)

  let hits = platforms.size ? live.filter(a => platforms.has(String(a.meta?.platform))) : live
  if (rest.length) {
    const narrowed = hits.filter(a => rest.every(w => hay(a).includes(w)))
    hits = narrowed.length || !platforms.size ? narrowed : hits
  }
  // A whole handle typed exactly wins outright.
  const exact = live.filter(a => norm(a.title) === q)
  if (exact.length === 1) return { status: 'ok', account: exact[0] }
  if (hits.length === 1) return { status: 'ok', account: hits[0] }
  if (!hits.length) return { status: 'not_found' }
  return {
    status: 'ambiguous',
    candidates: hits.slice(0, 8).map(a => ({ id: a.id, name: a.title, platform: String(a.meta?.platform ?? ''), business: a.meta?.business ?? null })),
  }
}

// ---------- the Monday Telegram nudge (called from app/api/cron-reminders) ----------
/** The live app address for links in messages. */
export function appUrl(): string {
  const set = process.env.APP_URL?.trim()
  if (set) return set.replace(/\/+$/, '')
  const prod = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim()
  if (prod) return `https://${prod.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`
  return 'https://cashflowos-ai-agents-psi.vercel.app'
}

const SETTING_TITLE = 'social'

/**
 * On Mondays from 09:00 MYT, once per week: Telegram the owner last week's followers
 * per active account and ask for this week's numbers. The week is remembered in the
 * settings row (category 'setting', title 'social', meta.last_nudge_week) BEFORE
 * sending, so a slow or failed send is never repeated. Returns a short status word.
 */
export async function socialNudge(opts: {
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
  // A failed read (or 2+ settings rows) must never lead to a send: we could not tell if it went already.
  if (readErr) return 'could not read settings'
  if (setting?.meta?.last_nudge_week === week) return 'already sent'
  if (!opts.telegramReady) return 'telegram not set up'

  // Claim the week BEFORE sending. Only the run that actually flips last_nudge_week
  // (or creates the row) sends; any racing run gets nothing back and stays quiet.
  if (setting) {
    const { data: claimed, error } = await supabase.from('records')
      .update({ meta: { ...(setting.meta ?? {}), last_nudge_week: week } })
      .eq('id', setting.id).eq('category', 'setting')
      .or(`meta->>last_nudge_week.is.null,meta->>last_nudge_week.neq.${week}`)
      .select('id')
    if (error) return 'could not save'
    if (!claimed?.length) return 'already sent'
  } else {
    // First time ever. The unique index on setting (category, title) makes a racing
    // duplicate insert fail: that run treats it as "someone else claimed it".
    const { error } = await supabase.from('records')
      .insert({ category: 'setting', title: SETTING_TITLE, status: 'active', amount: 0, meta: { last_nudge_week: week } })
    if (error) return error.code === '23505' ? 'already sent' : 'could not save'
  }

  const [{ data: accs }, { data: lastStats }] = await Promise.all([
    supabase.from('records').select('id, title, status, due_date, meta').eq('category', 'social').eq('status', 'active').limit(100),
    supabase.from('records').select('id, title, status, due_date, meta').eq('category', 'social_stat').eq('due_date', addDays(week, -7)).limit(500),
  ])

  const accounts = ((accs ?? []) as Row[]).sort((a, b) =>
    SOCIAL_PLATFORMS.indexOf(a.meta?.platform) - SOCIAL_PLATFORMS.indexOf(b.meta?.platform) || a.title.localeCompare(b.title))
  if (!accounts.length) return 'no active accounts'
  const last = new Map(((lastStats ?? []) as Row[]).map(s => [Number(s.meta?.social_id), Number(s.meta?.followers)]))

  const lines = accounts.map(a => {
    const f = last.get(a.id) ?? Number(a.meta?.followers)
    return `• ${esc(a.meta?.platform ?? '', 30)} ${esc(a.title, 60)}: <b>${fmtNum(Number.isFinite(f) ? f : null)}</b>${a.meta?.sample === true ? ' <i>(sample)</i>' : ''}`
  })
  const text =
    `📊 <b>Social numbers — week of ${esc(dayLabel(week))}</b>\n` +
    `Last week's followers:\n${lines.join('\n')}\n\n` +
    `Reply here with this week's numbers, e.g. <i>IG 1250, TikTok 830</i>\n` +
    `or update them at ${esc(appUrl() + '/social', 200)}`
  return (await opts.send(opts.owner, text)) ? 'sent' : 'failed'
}
