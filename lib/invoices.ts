import type { Rec } from './records'

// Shared rules for the Invoices & Quotes tab (used by the page, its actions and the bot).
export const isQuote = (r: Pick<Rec, 'meta'>) => String(r.meta?.doc_type || '').toLowerCase() === 'quote'
export const CLOSED = new Set(['paid', 'cancelled', 'accepted'])

/** An unpaid invoice whose due date has passed. */
export function isOverdueInvoice(r: Rec, today: string): boolean {
  if (isQuote(r)) return false
  const s = (r.status || '').toLowerCase()
  if (s === 'overdue') return true
  return !CLOSED.has(s) && s !== 'draft' && !!r.due_date && r.due_date < today
}

/** Next number in a series, e.g. INV-2026-014 → INV-2026-015. */
export function nextNumber(rows: Rec[], prefix: 'INV' | 'QT', year: string): string {
  const head = `${prefix}-${year}-`
  let max = 0
  for (const r of rows) {
    const n = String(r.meta?.number || '')
    if (n.startsWith(head)) max = Math.max(max, Number(n.slice(head.length)) || 0)
  }
  return head + String(max + 1).padStart(3, '0')
}
