// What each editable tab's "Add / Edit" form contains, and where each field is
// stored in the `records` table. Shared by the form (browser) and the save
// action (server) — the server only accepts the fields listed here.

export type FieldType = 'text' | 'number' | 'date' | 'time' | 'select' | 'textarea'
export type FieldDef = {
  key: string            // 'title' | 'status' | 'amount' | 'due_date' | 'notes' | 'meta.<name>'
  label: string
  type: FieldType
  required?: boolean
  options?: string[]     // for select
  suggestions?: string[] // for text (a pick-list you can also type over)
  /** for select: what to show for each stored value (the 'meta.business' field is labelled from the switcher's names instead). */
  optionLabels?: Record<string, string>
}
export type TabForm = { category: string; noun: string; defaultStatus: string; fields: FieldDef[] }

import { BUSINESS_KEYS } from './business-names'
import { CRM_FORMS } from './forms/crm'
import { CALENDAR_FORMS } from './forms/calendar'
import { HR_FORMS } from './forms/hr'
import { SOCIAL_FORMS } from './forms/social'
import { WEB_FORMS } from './forms/web'
import { UT_FORMS } from './forms/unit-trust'

/** Which business a row belongs to ('' = General, shows only under "All businesses"). */
export const BUSINESS_FIELD: FieldDef = { key: 'meta.business', label: 'Business', type: 'select', options: ['', ...BUSINESS_KEYS] }

const BASE_FORMS: Record<string, TabForm> = {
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
  inventory: {
    category: 'product', noun: 'item', defaultStatus: 'active',
    fields: [
      { key: 'title', label: 'Product or service', type: 'text', required: true },
      { key: 'meta.kind', label: 'Type', type: 'text', suggestions: ['Product', 'Service'] },
      { key: 'meta.sku', label: 'Code (SKU)', type: 'text' },
      { key: 'amount', label: 'Selling price (RM)', type: 'number', required: true },
      { key: 'meta.cost', label: 'Cost (RM)', type: 'number' },
      { key: 'meta.stock', label: 'In stock (blank for services)', type: 'number' },
      { key: 'meta.reorder', label: 'Re-order when stock reaches', type: 'number' },
      { key: 'status', label: 'Status', type: 'select', options: ['active', 'inactive'] },
      { key: 'notes', label: 'Notes', type: 'textarea' },
    ],
  },
  staff: {
    category: 'staff', noun: 'staff member', defaultStatus: 'active',
    fields: [
      { key: 'title', label: 'Full name', type: 'text', required: true },
      { key: 'meta.role', label: 'Role', type: 'text', suggestions: ['Manager', 'Sales Executive', 'Marketing Executive', 'Operations Executive', 'Account Assistant', 'Technician', 'Intern'] },
      { key: 'meta.department', label: 'Department', type: 'text', suggestions: ['Marketing', 'Operations', 'Finance', 'Management'] },
      { key: 'meta.phone', label: 'Phone', type: 'text' },
      { key: 'due_date', label: 'Start date', type: 'date' },
      { key: 'amount', label: 'Monthly salary (RM)', type: 'number' },
      { key: 'meta.leave_left', label: 'Leave days left', type: 'number' },
      { key: 'status', label: 'Status', type: 'select', options: ['active', 'on leave', 'probation', 'resigned'] },
      { key: 'notes', label: 'Notes', type: 'textarea' },
    ],
  },
  invoices: {
    category: 'invoice', noun: 'quote or invoice', defaultStatus: 'draft',
    fields: [
      { key: 'meta.number', label: 'Number', type: 'text', required: true },
      { key: 'meta.doc_type', label: 'Quote or invoice', type: 'text', required: true, suggestions: ['Quote', 'Invoice'] },
      { key: 'title', label: 'For (customer)', type: 'text', required: true },
      { key: 'meta.items', label: 'What it covers', type: 'text' },
      { key: 'amount', label: 'Total (RM)', type: 'number', required: true },
      { key: 'status', label: 'Status', type: 'select', options: ['draft', 'sent', 'accepted', 'paid', 'overdue', 'cancelled'] },
      { key: 'due_date', label: 'Due / valid until', type: 'date' },
      { key: 'notes', label: 'Notes', type: 'textarea' },
    ],
  },
  documents: {
    category: 'doc', noun: 'document', defaultStatus: 'active',
    fields: [
      { key: 'title', label: 'Document', type: 'text', required: true },
      { key: 'meta.type', label: 'Type', type: 'text', suggestions: ['Licence', 'Registration', 'Contract', 'Insurance', 'Tax', 'Policy', 'Certificate'] },
      { key: 'meta.ref', label: 'Reference no.', type: 'text' },
      { key: 'meta.holder', label: 'Kept by', type: 'text' },
      { key: 'due_date', label: 'Expiry / renewal date', type: 'date' },
      { key: 'status', label: 'Status', type: 'select', options: ['active', 'filed', 'renewing', 'expired'] },
      { key: 'notes', label: 'Notes', type: 'textarea' },
    ],
  },
  'purchase-orders': {
    category: 'po', noun: 'purchase order', defaultStatus: 'ordered',
    fields: [
      { key: 'meta.number', label: 'PO number', type: 'text', required: true },
      { key: 'title', label: 'Supplier', type: 'text', required: true },
      { key: 'meta.product', label: 'Item (as named in Inventory)', type: 'text', required: true },
      { key: 'meta.qty', label: 'Quantity', type: 'number', required: true },
      { key: 'meta.unit_cost', label: 'Cost per unit (RM)', type: 'number', required: true },
      { key: 'due_date', label: 'Expected delivery', type: 'date' },
      { key: 'status', label: 'Status', type: 'select', options: ['draft', 'ordered', 'received', 'paid', 'done', 'cancelled'] },
      { key: 'notes', label: 'Notes', type: 'textarea' },
    ],
  },
  payroll: {
    category: 'payroll', noun: 'payslip', defaultStatus: 'draft',
    fields: [
      { key: 'title', label: 'Staff name', type: 'text', required: true },
      { key: 'meta.month', label: 'Month (YYYY-MM)', type: 'text', required: true },
      { key: 'meta.basic', label: 'Basic salary (RM)', type: 'number', required: true },
      { key: 'meta.allowance', label: 'Allowances / overtime (RM)', type: 'number' },
      { key: 'meta.other_deductions', label: 'Other deductions, e.g. PCB tax, advance (RM)', type: 'number' },
      { key: 'status', label: 'Status', type: 'select', options: ['draft', 'approved', 'paid'] },
      { key: 'notes', label: 'Notes', type: 'textarea' },
    ],
  },
}

// Business-owned tabs get the "Business" picker right after their first field.
const WITH_BUSINESS = ['cash-in', 'cash-out', 'leads', 'customers', 'content', 'tasks', 'inventory', 'invoices', 'purchase-orders']
for (const tab of WITH_BUSINESS) {
  const f = BASE_FORMS[tab]
  if (f && !f.fields.some(x => x.key === 'meta.business')) f.fields.splice(1, 0, BUSINESS_FIELD)
}

// Each area keeps its own forms in lib/forms/*.ts so they can grow independently.
export const RECORD_FORMS: Record<string, TabForm> = { ...BASE_FORMS, ...CRM_FORMS, ...CALENDAR_FORMS, ...HR_FORMS, ...SOCIAL_FORMS, ...WEB_FORMS, ...UT_FORMS }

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
