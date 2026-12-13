import { rm, isSample, type Rec } from './records'
import { isQuote, isOverdueInvoice, CLOSED as INVOICE_CLOSED } from './invoices'
import { BUSINESS_KEYS, DEFAULT_BUSINESS_NAMES, type BusinessKey } from './business-names'

// The extra sections of the 8 AM Telegram brief: money & who owes you (split per
// business), today's to-dos, today's appointments, operations alerts and the
// payroll reminder. Plain rules, no AI, so it always works and costs nothing. Text goes out as Telegram HTML.

const DONE = new Set(['done', 'paid', 'closed', 'cancelled', 'reversed', 'renewed', 'resigned'])
const st = (r: Rec) => (r.status || '').toLowerCase()
export const esc = (s: unknown, max = 80) => {
  const t = String(s ?? '')
  const cut = t.length > max ? t.slice(0, max - 1) + '…' : t
  return cut.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/** Today's date in Malaysia (YYYY-MM-DD), so a manual run before 8 AM uses the right day. */
export const todayMYT = () => new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10)
const sum = (rows: Rec[]) => rows.reduce((s, r) => s + Number(r.amount || 0), 0)
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000)

/** Up to `max` bullet lines, then "+N more". */
function list(rows: Rec[], line: (r: Rec) => string, max = 3): string {
  const out = rows.slice(0, max).map((r) => `• ${line(r)}`)
  if (rows.length > max) out.push(`  …and ${rows.length - max} more`)
  return out.join('\n')
}

// Money still owed to you: Cash In entries waiting + invoices sent but not paid.
// (A paid invoice already lands in Cash In as paid, so nothing is counted twice.)
const WAITING = new Set(['waiting', 'unpaid', 'overdue', 'pending'])
const isOwed = (r: Rec) =>
  (r.category === 'cash_in' && WAITING.has(st(r))) ||
  (r.category === 'invoice' && !isQuote(r) && !INVOICE_CLOSED.has(st(r)) && st(r) !== 'draft')

/**
 * The brief's extra sections. `names` = the business display names from
 * getSettings() (lib/settings.ts); rows without meta.business show as 'General'.
 */
export function briefSections(
  rows: Rec[],
  today: string,
  waitingYes: number,
  names: Record<BusinessKey, string> = DEFAULT_BUSINESS_NAMES,
): string {
  const month = today.slice(0, 7)
  const parts: string[] = []

  // ── 💰 Money & who owes you ────────────────────────────────────────────────
  const inMonth = (r: Rec) => (r.due_date || r.created_at || '').slice(0, 7) === month
  const cashIn = sum(rows.filter((r) => r.category === 'cash_in' && inMonth(r)))
  const cashOut = sum(rows.filter((r) => r.category === 'cash_out' && inMonth(r)))
  const invoices = rows.filter((r) => r.category === 'invoice')
  const overdue = invoices
    .filter((r) => isOverdueInvoice(r, today))
    .sort((a, b) => (a.due_date || '').localeCompare(b.due_date || ''))
  const quotes = invoices.filter((r) => isQuote(r) && st(r) === 'sent')
  const owedAll = sum(rows.filter(isOwed))
  // One line per business that has any numbers (this month's in/out, owed all-time).
  const bizOf = (r: Rec): BusinessKey | 'general' =>
    (BUSINESS_KEYS as readonly string[]).includes(r.meta?.business) ? r.meta.business : 'general'
  const bizLines: string[] = []
  for (const key of [...BUSINESS_KEYS, 'general'] as const) {
    const mine = rows.filter((r) => bizOf(r) === key)
    const bIn = sum(mine.filter((r) => r.category === 'cash_in' && inMonth(r)))
    const bOut = sum(mine.filter((r) => r.category === 'cash_out' && inMonth(r)))
    const bOwed = sum(mine.filter(isOwed))
    if (!bIn && !bOut && !bOwed) continue
    const label = key === 'general' ? 'General' : names[key] || DEFAULT_BUSINESS_NAMES[key]
    bizLines.push(`• <b>${esc(label, 40)}</b>: in ${rm(bIn)} · out ${rm(bOut)} · owed to you ${rm(bOwed)}`)
  }
  let money = bizLines.length
    ? `This month, by business:\n${bizLines.join('\n')}\n` +
      `<b>Total</b>: in <b>${rm(cashIn)}</b> · out <b>${rm(cashOut)}</b> · net <b>${rm(cashIn - cashOut)}</b> · owed to you <b>${rm(owedAll)}</b>`
    : `This month: nothing in or out yet, and nobody owes you.`
  money += overdue.length
    ? `\n🔴 <b>${overdue.length}</b> overdue invoice${overdue.length > 1 ? 's' : ''} · <b>${rm(sum(overdue))}</b>\n` +
      list(overdue, (r) => `${esc(r.meta?.number || '')} ${esc(r.title)} — ${rm(Number(r.amount || 0))}, due ${esc(r.due_date)}`)
    : `\n✅ No overdue invoices.`
  if (quotes.length) money += `\n📝 <b>${quotes.length}</b> quote${quotes.length > 1 ? 's' : ''} waiting for the customer · ${rm(sum(quotes))}`
  parts.push(`💰 <b>Money</b>\n${money}`)

  // ── ✅ Today's to-dos ──────────────────────────────────────────────────────
  const tasks = rows
    .filter((r) => r.category === 'task' && !DONE.has(st(r)) && r.due_date && r.due_date <= today)
    .sort((a, b) => (a.due_date || '').localeCompare(b.due_date || ''))
  const dueToday = tasks.filter((r) => r.due_date === today).length
  let todo = tasks.length
    ? `<b>${dueToday}</b> due today · <b>${tasks.length - dueToday}</b> overdue\n` +
      list(tasks, (r) => `${esc(r.title)}${r.due_date! < today ? ` <i>(since ${esc(r.due_date)})</i>` : ''}`, 5)
    : 'Nothing due today. 🎉'
  if (waitingYes) todo += `\n🙋 <b>${waitingYes}</b> waiting on your YES (Approvals tab)`
  parts.push(`✅ <b>Today</b>\n${todo}`)

  // ── 📅 Today's appointments ────────────────────────────────────────────────
  const appts = rows
    .filter((r) => r.category === 'appointment' && r.due_date === today && st(r) === 'scheduled')
    .sort((a, b) => String(a.meta?.time || '99:99').localeCompare(String(b.meta?.time || '99:99')))
  if (appts.length) {
    const line = (r: Rec) => {
      const biz = (BUSINESS_KEYS as readonly string[]).includes(r.meta?.business)
        ? ` (${esc(names[r.meta.business as BusinessKey] || DEFAULT_BUSINESS_NAMES[r.meta.business as BusinessKey], 40)})`
        : ''
      return `${r.meta?.time ? esc(r.meta.time, 5) + ' ' : ''}${esc(r.title)}${biz}`
    }
    const shown = appts.slice(0, 8).map((r) => `• ${line(r)}`)
    if (appts.length > 8) shown.push(`  …and ${appts.length - 8} more`)
    parts.push(`📅 <b>Today's appointments</b>\n${shown.join('\n')}`)
  }

  // ── 📦 Operations alerts ───────────────────────────────────────────────────
  const ops: string[] = []
  const pos = rows.filter((r) => r.category === 'po')
  const late = pos
    .filter((r) => st(r) === 'ordered' && r.due_date && r.due_date < today)
    .sort((a, b) => (a.due_date || '').localeCompare(b.due_date || ''))
  if (late.length)
    ops.push(`🚚 <b>${late.length}</b> late deliver${late.length > 1 ? 'ies' : 'y'}\n` +
      list(late, (r) => `${esc(r.meta?.number || '')} ${esc(r.title)} — expected ${esc(r.due_date)}`))
  const toPay = pos.filter((r) => st(r) === 'received')
  if (toPay.length) ops.push(`💳 <b>${toPay.length}</b> supplier order${toPay.length > 1 ? 's' : ''} received, not paid · ${rm(sum(toPay))}`)
  const svc = (r: Rec) => String(r.meta?.kind || '').toLowerCase() === 'service'
  const tracked = (r: Rec) => !svc(r) && r.meta?.stock !== undefined && r.meta?.stock !== null && r.meta?.stock !== ''
  const low = rows.filter((r) => r.category === 'product' && st(r) !== 'inactive' && tracked(r) && Number(r.meta!.stock) <= Number(r.meta?.reorder ?? 0))
  if (low.length) ops.push(`📉 <b>${low.length}</b> low on stock\n` + list(low, (r) => `${esc(r.title)} — ${Number(r.meta!.stock)} left`))
  const docs = rows
    .filter((r) => r.category === 'doc' && r.due_date && !DONE.has(st(r)) && daysBetween(today, r.due_date) <= 30)
    .sort((a, b) => (a.due_date || '').localeCompare(b.due_date || ''))
  if (docs.length)
    ops.push(`📄 <b>${docs.length}</b> document${docs.length > 1 ? 's' : ''} expired or expiring within 30 days\n` +
      list(docs, (r) => {
        const d = daysBetween(today, r.due_date!)
        return `${esc(r.title)} — ${d < 0 ? `expired ${-d} days ago` : d === 0 ? 'expires today' : `in ${d} days`}`
      }))
  parts.push(`📦 <b>Operations</b>\n${ops.length ? ops.join('\n') : 'All clear — no late orders, low stock or expiring documents.'}`)

  // ── 👥 Payroll reminder (from the 25th) ────────────────────────────────────
  if (Number(today.slice(8, 10)) >= 25) {
    const slips = rows.filter((r) => r.category === 'payroll' && r.meta?.month === month)
    const unpaid = slips.filter((r) => st(r) !== 'paid')
    const label = new Date(`${month}-01T00:00:00Z`).toLocaleString('en-MY', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    if (!slips.length) parts.push(`👥 <b>Payroll</b>\n${label} payroll hasn't been run yet. Open Payroll → Run payroll.`)
    else if (unpaid.length) parts.push(`👥 <b>Payroll</b>\n${unpaid.length} ${label} payslip${unpaid.length > 1 ? 's' : ''} not paid yet · net ${rm(sum(unpaid))}`)
  }

  if (rows.some(isSample)) parts.push(`<i>🧪 Includes sample (practice) data.</i>`)
  return parts.join('\n\n')
}
