import type { FieldDef, TabForm } from '../record-fields'
import { BUSINESS_KEYS } from '../business-names'

// Add / Edit forms for the CALENDAR tabs. Merged into RECORD_FORMS (lib/record-fields.ts).
// NOTE: appointments and reminders are saved through app/_actions/calendar.ts (not the
// generic saveRecord), so Google Calendar sync and repeat roll-overs always happen.

// Same as BUSINESS_FIELD in lib/record-fields.ts. Defined here because record-fields imports
// this file (importing the value back would be a circular import that crashes at load).
const BUSINESS_FIELD: FieldDef = { key: 'meta.business', label: 'Business', type: 'select', options: ['', ...BUSINESS_KEYS] }

export const APPOINTMENT_STATUSES = ['scheduled', 'done', 'cancelled', 'no-show'] as const
export const REMINDER_STATUSES = ['pending', 'sent', 'done'] as const
export const REPEATS = ['none', 'daily', 'weekly', 'monthly'] as const

export const CALENDAR_FORMS: Record<string, TabForm> = {
  appointments: {
    category: 'appointment', noun: 'appointment', defaultStatus: 'scheduled',
    fields: [
      { key: 'title', label: 'What / with whom', type: 'text', required: true },
      BUSINESS_FIELD,
      { key: 'due_date', label: 'Date', type: 'date', required: true },
      { key: 'meta.time', label: 'Start time', type: 'time' },
      { key: 'meta.duration_min', label: 'How long (minutes)', type: 'number' },
      { key: 'meta.customer', label: 'Customer name', type: 'text' },
      { key: 'meta.customer_email', label: 'Customer email', type: 'text' },
      { key: 'meta.customer_phone', label: 'Customer phone', type: 'text' },
      { key: 'meta.location', label: 'Place or meeting link', type: 'text', suggestions: ['Office', 'Google Meet', 'Zoom', 'Phone call', 'Customer’s place'] },
      { key: 'meta.owner', label: 'Who runs it', type: 'text' },
      { key: 'status', label: 'Status', type: 'select', options: [...APPOINTMENT_STATUSES], optionLabels: { scheduled: 'Scheduled', done: 'Done', cancelled: 'Cancelled', 'no-show': 'No-show' } },
      { key: 'notes', label: 'Notes', type: 'textarea' },
    ],
  },
  reminders: {
    category: 'reminder', noun: 'reminder', defaultStatus: 'pending',
    fields: [
      { key: 'title', label: 'Remind about', type: 'text', required: true },
      { key: 'due_date', label: 'Date', type: 'date', required: true },
      { key: 'meta.time', label: 'Time', type: 'time' },
      { key: 'meta.for', label: 'For whom ("me", "all" or a username)', type: 'text', suggestions: ['me', 'all'] },
      { key: 'meta.repeat', label: 'Repeat', type: 'select', options: [...REPEATS], optionLabels: { none: 'Does not repeat', daily: 'Every day', weekly: 'Every week', monthly: 'Every month' } },
      { key: 'meta.link', label: 'Open this page (optional, e.g. /payroll)', type: 'text' },
      { key: 'status', label: 'Status', type: 'select', options: [...REMINDER_STATUSES], optionLabels: { pending: 'Pending', sent: 'Sent', done: 'Done' } },
      { key: 'notes', label: 'Notes', type: 'textarea' },
    ],
  },
}
