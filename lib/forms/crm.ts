import type { FieldDef, TabForm } from '../record-fields'
import { BUSINESS_KEYS } from '../business-names'

// Add / Edit forms for the CRM tabs. Merged into RECORD_FORMS (lib/record-fields.ts),
// where they override the base 'leads' and 'customers' forms.
//
// The business picker is the same as BUSINESS_FIELD in lib/record-fields.ts. It is
// written out here (not imported) because record-fields.ts imports THIS file, and a
// value import back the other way would be read before it exists.
const BUSINESS: FieldDef = { key: 'meta.business', label: 'Business', type: 'select', options: ['', ...BUSINESS_KEYS] }

const EMAIL: FieldDef = { key: 'meta.email', label: 'Email', type: 'text' }
const PHONE: FieldDef = { key: 'meta.phone', label: 'Phone (e.g. 012-345 6789)', type: 'text' }

// Keep these field keys: the Telegram bot, the Dashboard funnel and the 3D World read them.
export const CRM_FORMS: Record<string, TabForm> = {
  leads: {
    category: 'lead', noun: 'lead', defaultStatus: 'new',
    fields: [
      { key: 'title', label: 'Lead name', type: 'text', required: true },
      BUSINESS,
      { key: 'status', label: 'Stage', type: 'select', options: ['new', 'contacted', 'appointment', 'closed', 'nurture'] },
      EMAIL,
      PHONE,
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
      BUSINESS,
      { key: 'meta.company', label: 'Company', type: 'text' },
      EMAIL,
      PHONE,
      { key: 'meta.since', label: 'Customer since', type: 'date' },
      { key: 'meta.owes', label: 'Owes (RM)', type: 'number' },
      { key: 'meta.last_touch', label: 'Last touch', type: 'text' },
      { key: 'meta.next', label: 'Next action', type: 'text' },
      { key: 'notes', label: 'Notes', type: 'textarea' },
    ],
  },
}
