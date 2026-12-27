import 'server-only'
import { dayLabel, timeLabel } from './calendar'

// Email through Resend's HTTP API (https://resend.com) — plain fetch, no library.
// Needs RESEND_API_KEY and EMAIL_FROM (e.g. "High End Point <hello@yourdomain.com>",
// on a domain verified in Resend). Without them, nothing is sent and callers get
// { ok: false, skipped: true } so they can say "email not set up".

export const emailReady = () => !!process.env.RESEND_API_KEY?.trim() && !!process.env.EMAIL_FROM?.trim()

export type EmailResult = { ok: boolean; skipped?: boolean; error?: string }

export async function sendEmail(to: string, subject: string, html: string, text: string, opts: { fromName?: string; replyTo?: string; headers?: Record<string, string> } = {}): Promise<EmailResult> {
  const key = process.env.RESEND_API_KEY?.trim()
  const envFrom = process.env.EMAIL_FROM?.trim()
  if (!key || !envFrom) return { ok: false, skipped: true }
  // Same sending address, another display name (e.g. "Légère Wear <noreply@…>").
  const addr = envFrom.match(/<([^>]+)>/)?.[1] || envFrom
  const from = opts.fromName ? `${opts.fromName.replace(/[<>"\r\n]/g, '')} <${addr}>` : envFrom
  if (!isEmail(to)) return { ok: false, error: 'bad address' }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [to], subject: subject.replace(/[\r\n]+/g, ' ').slice(0, 200), html, text, ...(opts.replyTo && isEmail(opts.replyTo) ? { reply_to: opts.replyTo } : {}), ...(opts.headers ? { headers: opts.headers } : {}) }),
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      console.error('[CAL] Resend failed:', body?.message || res.status)
      return { ok: false, error: String(body?.message || res.status) }
    }
    return { ok: true }
  } catch (e) {
    console.error('[CAL] Resend threw:', e)
    return { ok: false, error: 'network' }
  }
}

export const isEmail = (s: unknown): s is string =>
  typeof s === 'string' && s.length <= 200 && /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(s)

/** Escape text for HTML. */
export const escHtml = (s: unknown) =>
  String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

/** The customer reminder email for an appointment (tomorrow, or in about 2 hours). */
export function appointmentEmail(a: {
  business: string
  customer?: string | null
  title: string
  date: string
  time?: string | null
  location?: string | null
  when: 'tomorrow' | 'soon'
}): { subject: string; html: string; text: string } {
  const dateTxt = dayLabel(a.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const timeTxt = timeLabel(a.time) || 'Time to be confirmed'
  const hello = a.customer ? `Hi ${a.customer},` : 'Hello,'
  const lead = a.when === 'tomorrow'
    ? 'This is a friendly reminder of your appointment with us tomorrow.'
    : 'A quick reminder: your appointment with us is coming up soon today.'
  const subject = a.when === 'tomorrow'
    ? `Reminder: your appointment tomorrow with ${a.business}`
    : `See you soon: your appointment today at ${timeTxt}`

  const row = (label: string, value: string) =>
    `<tr><td style="padding:6px 0;color:#6B7280;font-size:13px;width:90px;vertical-align:top">${escHtml(label)}</td>` +
    `<td style="padding:6px 0;color:#1F2329;font-size:15px;font-weight:600">${escHtml(value)}</td></tr>`

  const html = `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#F3F4F6;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F3F4F6;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#FFFFFF;border-radius:14px;overflow:hidden;border:1px solid #E5E7EB">
<tr><td style="background:#1F2329;padding:18px 24px;color:#E3C46B;font-size:17px;font-weight:800;letter-spacing:.02em">${escHtml(a.business)}</td></tr>
<tr><td style="padding:24px">
<p style="margin:0 0 12px;color:#1F2329;font-size:15px">${escHtml(hello)}</p>
<p style="margin:0 0 18px;color:#374151;font-size:15px;line-height:1.5">${escHtml(lead)}</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-top:1px solid #E5E7EB;border-bottom:1px solid #E5E7EB;margin-bottom:18px">
${row('What', a.title)}${row('Date', dateTxt)}${row('Time', timeTxt + (a.time ? ' (Malaysia time)' : ''))}${a.location ? row('Where', a.location) : ''}
</table>
<p style="margin:0 0 6px;color:#374151;font-size:14px;line-height:1.5">If you need to change the time, simply reply to this email and we will gladly reschedule.</p>
<p style="margin:18px 0 0;color:#1F2329;font-size:14px">Thank you,<br><strong>${escHtml(a.business)}</strong></p>
</td></tr>
<tr><td style="background:#FAFAF7;padding:12px 24px;color:#9CA3AF;font-size:11px;border-top:3px solid #A50016">You are receiving this because you have an appointment booked with ${escHtml(a.business)}.</td></tr>
</table></td></tr></table></body></html>`

  const text = [
    hello, '', lead, '',
    `What: ${a.title}`, `Date: ${dateTxt}`, `Time: ${timeTxt}${a.time ? ' (Malaysia time)' : ''}`,
    a.location ? `Where: ${a.location}` : '',
    '', 'If you need to change the time, simply reply to this email and we will gladly reschedule.',
    '', 'Thank you,', a.business,
  ].filter(l => l !== null).join('\n')

  return { subject, html, text }
}
