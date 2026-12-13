import type { FieldDef, TabForm } from '../record-fields'
import { BUSINESS_KEYS } from '../business-names'

// Add / Edit forms for the HR tabs. Merged into RECORD_FORMS (lib/record-fields.ts).
// Leave, attendance, claims and candidates use their own forms + server actions
// (app/_actions/hr.ts) because saving them also works out days, lateness, Cash Out…

// Same shape as BUSINESS_FIELD in lib/record-fields.ts. Defined here because that
// file imports this one (importing it back would be circular at load time).
const BUSINESS: FieldDef = { key: 'meta.business', label: 'Business', type: 'select', options: ['', ...BUSINESS_KEYS] }

export const HR_FORMS: Record<string, TabForm> = {
  // Staff: the original fields + the app login link and yearly leave entitlements.
  staff: {
    category: 'staff', noun: 'staff member', defaultStatus: 'active',
    fields: [
      { key: 'title', label: 'Full name', type: 'text', required: true },
      { key: 'meta.role', label: 'Role', type: 'text', suggestions: ['Manager', 'Sales Executive', 'Marketing Executive', 'Operations Executive', 'Account Assistant', 'Technician', 'Intern'] },
      { key: 'meta.department', label: 'Department', type: 'text', suggestions: ['Marketing', 'Operations', 'Finance', 'Management'] },
      { key: 'meta.phone', label: 'Phone', type: 'text' },
      { key: 'meta.email', label: 'Email', type: 'text' },
      { key: 'meta.username', label: 'App login (username)', type: 'text' },
      { key: 'due_date', label: 'Start date', type: 'date' },
      { key: 'amount', label: 'Monthly salary (RM)', type: 'number' },
      { key: 'meta.annual_leave', label: 'Annual leave per year (days, default 14)', type: 'number' },
      { key: 'meta.medical_leave', label: 'Medical leave per year (days, default 14)', type: 'number' },
      { key: 'meta.leave_left', label: 'Annual leave days left', type: 'number' },
      { key: 'status', label: 'Status', type: 'select', options: ['active', 'on leave', 'probation', 'resigned'] },
      { key: 'notes', label: 'Notes', type: 'textarea' },
    ],
  },
  // Hiring tab: the generic editor handles job openings (candidates have their own form).
  hiring: {
    category: 'job', noun: 'job opening', defaultStatus: 'open',
    fields: [
      { key: 'title', label: 'Role', type: 'text', required: true },
      BUSINESS,
      { key: 'meta.department', label: 'Department', type: 'text', suggestions: ['Marketing', 'Operations', 'Finance', 'Management', 'Sales'] },
      { key: 'meta.openings', label: 'Openings', type: 'number' },
      { key: 'status', label: 'Status', type: 'select', options: ['open', 'paused', 'closed'] },
      { key: 'notes', label: 'Notes', type: 'textarea' },
    ],
  },
}
