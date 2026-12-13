import type { FieldDef, TabForm } from '../record-fields'
import { BUSINESS_KEYS } from '../business-names'

// Add / Edit forms for the Websites & Sales Feed tab. Merged into RECORD_FORMS (lib/record-fields.ts).
//
// The business picker is the same as BUSINESS_FIELD in lib/record-fields.ts, written
// out here because record-fields.ts imports THIS file (a value import back would be
// read before it exists).
//
// Never add the API key fields (meta.key_hash / meta.key_hint) here: keys are only
// made by the "Create key" button (app/_actions/websites.ts). The generic save keeps
// every meta field it does not know, so editing a website never loses its key.
const BUSINESS: FieldDef = { key: 'meta.business', label: 'Business', type: 'select', options: ['', ...BUSINESS_KEYS] }

export const WEB_FORMS: Record<string, TabForm> = {
  websites: {
    category: 'website', noun: 'website', defaultStatus: 'active',
    fields: [
      { key: 'title', label: 'Website name', type: 'text', required: true },
      BUSINESS,
      { key: 'meta.url', label: 'Web address (https://…)', type: 'text' },
      {
        key: 'meta.kind', label: 'What kind of site', type: 'select',
        options: ['shop', 'unit_trust', 'course', 'landing'],
        optionLabels: { shop: 'Online shop', unit_trust: 'Unit trust agent site', course: 'Course / digital products', landing: 'Landing page' },
      },
      {
        key: 'status', label: 'Status', type: 'select', options: ['active', 'paused'],
        optionLabels: { active: 'Active (accepts data)', paused: 'Paused (refuses data)' },
      },
      { key: 'notes', label: 'Notes', type: 'textarea' },
    ],
  },
}
