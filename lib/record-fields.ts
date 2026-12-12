// What each editable tab's "Add / Edit" form contains, and where each field is
// stored in the `records` table. Shared by the form (browser) and the save
// action (server) — the server only accepts the fields listed here.

export type FieldType = 'text' | 'number' | 'date' | 'select' | 'textarea'
export type FieldDef = {
  key: string            // 'title' | 'status' | 'amount' | 'due_date' | 'notes' | 'meta.<name>'
  label: string
  type: FieldType
  required?: boolean
  options?: string[]     // for select
  suggestions?: string[] // for text (a pick-list you can also type over)
}
export type TabForm = { category: string; noun: string; defaultStatus: string; fields: FieldDef[] }

export const RECORD_FORMS: Record<string, TabForm> = {
  'cash-in': {
    category: 'cash_in', noun: 'money-in entry', defaultStatus: 'waiting',
    fields: [
      { key: 'title', label: 'What', type: 'text', required: true },
      { key: 'meta.customer', label: 'From (customer)', type: 'text' },
      { key: 'amount', label: 'Amount (RM)', type: 'number', required: true },
      { key: 'status', label: 'Status', type: 'select', options: ['paid', 'waiting', 'pending', 'unpaid', 'overdue'] },
      { key: 'due_date', label: 'Due date', type: 'date' },
      { key: 'notes', label: 'Notes', type: 'textarea' },
    ],
  },
  'cash-out': {
    category: 'cash_out', noun: 'expense', defaultStatus: 'paid',
    fields: [
      { key: 'title', label: 'What', type: 'text', required: true },
      { key: 'meta.category', label: 'Category', type: 'text', suggestions: ['Meals', 'Transport', 'Software', 'Marketing', 'Supplies', 'Rent', 'Utilities', 'Salary', 'Groceries'] },
      { key: 'amount', label: 'Amount (RM)', type: 'number', required: true },
      { key: 'status', label: 'Status', type: 'select', options: ['paid', 'filed', 'pending'] },
      { key: 'due_date', label: 'Date', type: 'date' },
      { key: 'notes', label: 'Notes', type: 'textarea' },
    ],
  },
  leads: {
    category: 'lead', noun: 'lead', defaultStatus: 'new',
    fields: [
      { key: 'title', label: 'Lead name', type: 'text', required: true },
      { key: 'status', label: 'Stage', type: 'select', options: ['new', 'contacted', 'appointment', 'closed', 'nurture'] },
      { key: 'meta.potential', label: 'Potential (RM)', type: 'number' },
      { key: 'meta.next', label: 'Next step', type: 'text' },
      { key: 'due_date', label: 'Follow up by', type: 'date' },
      { key: 'meta.source', label: 'Source', type: 'text', suggestions: ['Instagram', 'Facebook', 'TikTok', 'WhatsApp', 'Referral', 'Website', 'Walk-in'] },
      { key: 'notes', label: 'Notes', type: 'textarea' },
    ],
  },
  customers: {
    category: 'customer', noun: 'customer', defaultStatus: 'active',
    fields: [
      { key: 'title', label: 'Customer', type: 'text', required: true },
      { key: 'meta.company', label: 'Company', type: 'text' },
      { key: 'meta.owes', label: 'Owes (RM)', type: 'number' },
      { key: 'meta.last_touch', label: 'Last touch', type: 'text' },
      { key: 'meta.next', label: 'Next action', type: 'text' },
      { key: 'notes', label: 'Notes', type: 'textarea' },
    ],
  },
  content: {
    category: 'content', noun: 'content item', defaultStatus: 'draft',
    fields: [
      { key: 'title', label: 'Title', type: 'text', required: true },
      { key: 'meta.format', label: 'Format', type: 'text', suggestions: ['Post', 'Reel', 'Carousel', 'Story', 'Video', 'Ad'] },
      { key: 'meta.platform', label: 'Platform', type: 'text', suggestions: ['Instagram', 'Facebook', 'TikTok', 'LinkedIn', 'YouTube', 'X'] },
      { key: 'status', label: 'Status', type: 'select', options: ['draft', 'scheduled', 'posted'] },
      { key: 'due_date', label: 'Date', type: 'date' },
      { key: 'meta.views', label: 'Views', type: 'number' },
      { key: 'notes', label: 'Notes', type: 'textarea' },
    ],
  },
  tasks: {
    category: 'task', noun: 'task', defaultStatus: 'open',
    fields: [
      { key: 'title', label: 'Task', type: 'text', required: true },
      { key: 'due_date', label: 'Due date', type: 'date' },
      { key: 'status', label: 'Status', type: 'select', options: ['open', 'done'] },
      { key: 'meta.owner', label: 'Who', type: 'text' },
      { key: 'notes', label: 'Notes', type: 'textarea' },
    ],
  },
}

/** The bits of a record the form needs (safe to send to the browser). */
export type EditableRecord = {
  id: number
  title: string
  status: string
  amount: number
  due_date: string | null
  notes: string | null
  meta: Record<string, any>
}

export const toEditable = (r: EditableRecord): EditableRecord => ({
  id: r.id, title: r.title, status: r.status, amount: r.amount, due_date: r.due_date, notes: r.notes, meta: r.meta ?? {},
})

export function readField(r: EditableRecord | null, key: string): string {
  if (!r) return ''
  const v = key.startsWith('meta.') ? r.meta?.[key.slice(5)] : (r as any)[key]
  return v === null || v === undefined ? '' : String(v)
}
