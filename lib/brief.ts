import { rm, isSample, type Rec } from './records'
import { isQuote, isOverdueInvoice } from './invoices'

// The extra sections of the 8 AM Telegram brief: money & who owes you, today's
// to-dos, operations alerts and the payroll reminder. Plain rules, no AI, so it
// always works and costs nothing. Text goes out as Telegram HTML.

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

export function briefSections(rows: Rec[], today: string, waitingYes: number): string {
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
  let money =
    `This month: in <b>${rm(cashIn)}</b> · out <b>${rm(cashOut)}</b> · net <b>${rm(cashIn - cashOut)}</b>`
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
