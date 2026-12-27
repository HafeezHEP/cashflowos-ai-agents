import { supabase, supabaseConfigured } from '@/lib/supabase'
import { sendMessage } from '@/lib/telegram'
import { esc } from '@/lib/brief'
import { getSettings } from '@/lib/settings'
import { cronAuthorized } from '@/lib/cron-auth'
import { addDays, dayLabel, isISODate, isTime, mytInstant, timeLabel, todayMYT } from '@/lib/calendar'
import { dueAt, finishPatch, forLabel, safeLink, type ReminderLike } from '@/lib/reminders'
import { appointmentEmail, emailReady, isEmail, sendEmail } from '@/lib/email'
import { isBusinessKey } from '@/lib/business-names'
import { socialNudge } from '@/lib/social'
import { weeklyReport } from '@/lib/weekly-report'
import { sampleFollowups } from '@/lib/sample-followup'

// Every 5 minutes (Supabase pg_cron job "hep-reminders", see supabase/round1-reminders.sql).
//  (a) Reminders whose date + time (Malaysia) has passed and that were not sent yet:
//      'me' / 'all' → Telegram to the owner; a username → shows in that person's bell only.
//      Then: marked 'sent', or a repeating one rolls forward to its next date.
//  (b) Appointments: Telegram the owner 30 minutes before; email the customer the day
//      before (from ~9 AM) and ~2 hours before. Sent keys are kept in meta.reminded, so
//      nothing is sent twice.
// Idempotent, at most 50 sends per run. Auth: lib/cron-auth.ts (fails closed).

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const MAX_SENDS = 50
/** Older than this, a missed reminder is quietly marked sent instead of pinging Telegram. */
const STALE_MS = 3 * 86_400_000

/** Telegram send that never throws. */
const tg = async (chat: string, text: string) => {
  try { return await sendMessage(chat, text) } catch (e) { console.error('[CAL] Telegram threw:', e); return false }
}

type Row = { id: number; title: string; status: string; due_date: string | null; notes: string | null; meta: Record<string, any> }

export async function GET(req: Request) {
  if (!(await cronAuthorized(req))) return new Response('forbidden', { status: 401 })
  if (!supabaseConfigured) return Response.json({ ok: false, error: 'database not set up' })

  const now = Date.now()
  const today = todayMYT()
  const owner = process.env.OWNER_CHAT_ID?.trim() || ''
  const telegramReady = !!owner && !!process.env.TELEGRAM_BOT_TOKEN?.trim()
  const mailReady = emailReady()
  let sends = 0
  const out = {
    reminders_sent: 0, reminders_bell_only: 0, reminders_rolled: 0, reminders_quiet: 0,
    appt_owner_telegram: 0, appt_emails: 0, failed: 0, capped: false,
    telegram: telegramReady ? 'ok' : 'telegram not set up',
    email: mailReady ? 'ok' : 'email not set up',
  }

  // ---------- (a) reminders ----------
  const { data: rems, error: remErr } = await supabase
    .from('records')
    .select('id, title, status, due_date, notes, meta')
    .eq('category', 'reminder')
    .eq('status', 'pending')
    .lte('due_date', today)
    .order('due_date', { ascending: false })
    .limit(200)
  if (remErr) console.error('[CAL] cron could not read reminders:', remErr.message)

  for (const raw of (rems ?? []) as Row[]) {
    const r: ReminderLike = { ...raw, meta: raw.meta ?? {} }
    const at = dueAt(r)
    if (at === null || at > now) continue
    const who = String(r.meta.for ?? 'me').toLowerCase()
    const toOwner = who === 'me' || who === 'all' || who === ''
    const stale = now - at > STALE_MS

    if (!toOwner) {
      // No Telegram per staff member yet: it stays pending and shows in their bell until
      // they tick it off (a repeating one then rolls forward to its next date).
      out.reminders_bell_only++
      continue
    }
    if (sends >= MAX_SENDS) { out.capped = true; break }

    // Claim it first (only if still pending on the same date), so two runs never both send.
    const patch = finishPatch(r, 'sent')
    const { data: claimed } = await supabase.from('records').update(patch)
      .eq('id', r.id).eq('category', 'reminder').eq('status', 'pending').eq('due_date', r.due_date as string)
      .select('id')
    if (!claimed?.length) continue
    if (patch.status === 'pending') out.reminders_rolled++

    if (!telegramReady || stale) { out.reminders_quiet++; continue }
    const link = safeLink(r.meta.link)
    const text =
      `⏰ <b>Reminder</b>: ${esc(r.title, 200)}\n` +
      `<i>${esc(dayLabel(r.due_date as string))}${isTime(r.meta.time) ? ' · ' + timeLabel(r.meta.time) : ''} · ${esc(forLabel(who))}</i>` +
      (raw.notes ? `\n${esc(raw.notes, 300)}` : '') +
      (link ? `\nOpen: ${esc(link)}` : '') +
      (patch.status === 'pending' ? `\n🔁 Next: ${esc(dayLabel(patch.due_date as string))}` : '')
    sends++
    if (await tg(owner, text)) out.reminders_sent++
    else out.failed++
  }

  // ---------- (b) appointments ----------
  const { data: appts, error: apErr } = await supabase
    .from('records')
    .select('id, title, status, due_date, notes, meta')
    .eq('category', 'appointment')
    .eq('status', 'scheduled')
    .gte('due_date', today)
    .lte('due_date', addDays(today, 1))
    .limit(300)
  if (apErr) console.error('[CAL] cron could not read appointments:', apErr.message)

  const settings = (appts?.length ?? 0) > 0 ? await getSettings() : null
  for (const a of (appts ?? []) as Row[]) {
    if (out.capped) break
    if (!isISODate(a.due_date)) continue
    const meta = a.meta ?? {}
    const time = isTime(meta.time) ? meta.time : null
    const start = mytInstant(a.due_date, time ?? '09:00')
    if (start <= now) continue
    const slot = `${a.due_date}T${time ?? 'allday'}` // a new date/time = fresh reminders
    const done = new Set<string>(Array.isArray(meta.reminded) ? meta.reminded : [])
    const due: { key: string; kind: 'owner' | 'tomorrow' | 'soon' }[] = []

    // Owner Telegram, 30 minutes before (timed appointments only).
    if (time && telegramReady && now >= start - 30 * 60_000) due.push({ key: `owner30:${slot}`, kind: 'owner' })
    // Sample (demo) appointments never email anyone.
    if (mailReady && isEmail(meta.customer_email) && meta.sample !== true) {
      // Day before, from 9 AM MYT until midnight.
      const dayBefore9 = mytInstant(addDays(a.due_date, -1), '09:00')
      if (now >= dayBefore9 && now < mytInstant(a.due_date, '00:00')) due.push({ key: `email_day:${slot}`, kind: 'tomorrow' })
      // About 2 hours before (timed appointments only).
      if (time && now >= start - 2 * 3_600_000) due.push({ key: `email_2h:${slot}`, kind: 'soon' })
    }
    const todo = due.filter(d => !done.has(d.key))
    if (!todo.length) continue
    if (sends + todo.length > MAX_SENDS) { out.capped = true; break }

    // Record the keys BEFORE sending, so a slow or failed send is never repeated.
    const newKeys = [...done, ...todo.map(d => d.key)].slice(-20)
    const { data: claimed } = await supabase.from('records').update({ meta: { ...meta, reminded: newKeys } })
      .eq('id', a.id).eq('category', 'appointment').eq('status', 'scheduled')
      .select('id')
    if (!claimed?.length) continue

    const bizName = isBusinessKey(meta.business) && settings ? settings.businessNames[meta.business] : 'High End Point'
    for (const d of todo) {
      sends++
      if (d.kind === 'owner') {
        const text =
          `📅 <b>In 30 minutes</b>: ${esc(a.title, 200)}\n` +
          `<i>${esc(timeLabel(time))}${meta.duration_min ? ` · ${esc(meta.duration_min)} min` : ''}${meta.location ? ' · ' + esc(meta.location, 120) : ''}</i>` +
          (meta.customer ? `\n👤 ${esc(meta.customer)}${meta.customer_phone ? ' · ' + esc(meta.customer_phone, 40) : ''}` : '') +
          (meta.owner ? `\nRun by: ${esc(meta.owner)}` : '')
        if (await tg(owner, text)) out.appt_owner_telegram++
        else out.failed++
      } else {
        const mail = appointmentEmail({
          business: bizName, customer: meta.customer, title: a.title, date: a.due_date,
          time, location: meta.location, when: d.kind,
        })
        const r = await sendEmail(meta.customer_email, mail.subject, mail.html, mail.text)
        if (r.ok) out.appt_emails++
        else out.failed++
      }
    }
  }

  // ---------- (c) social accounts: Monday 9 AM nudge (once a week, lib/social.ts) ----------
  let social_nudge = 'capped'
  if (sends < MAX_SENDS) {
    try {
      social_nudge = await socialNudge({ owner, telegramReady, send: tg })
      if (social_nudge === 'sent' || social_nudge === 'failed') sends++
    } catch (e) {
      console.error('[SOCIAL] nudge threw:', e)
      social_nudge = 'error'
    }
  }

  // ---------- (d) weekly report: Monday 9 AM, once a week (lib/weekly-report.ts) ----------
  let weekly_report = 'capped'
  if (sends < MAX_SENDS) {
    try {
      weekly_report = await weeklyReport({ owner, telegramReady, send: tg })
      if (weekly_report === 'sent' || weekly_report === 'failed') sends++
    } catch (e) {
      console.error('[WEEKLY] report threw:', e)
      weekly_report = 'error'
    }
  }

  // ---------- (e) shop: one follow-up email 3 days after a free sample (lib/sample-followup.ts) ----------
  let sample_followups: unknown = 'error'
  try {
    sample_followups = await sampleFollowups()
  } catch (e) {
    console.error('[SHOP] sample follow-ups threw:', e)
  }

  return Response.json({ ok: true, sends, ...out, social_nudge, weekly_report, sample_followups })
}
