import type { FieldDef, TabForm } from '../record-fields'
import { BUSINESS_KEYS } from '../business-names'

// Add / Edit forms for the Social Accounts tab. Merged into RECORD_FORMS (lib/record-fields.ts).
// The weekly numbers and the ads checklist have their own forms + server actions
// (app/_actions/social.ts), because they write more than one row.

/** The platforms a social account can be on (stored in meta.platform). Shared with lib/social.ts. */
export const SOCIAL_PLATFORMS = ['Facebook', 'Instagram', 'TikTok', 'YouTube', 'LinkedIn', 'Google Business'] as const
export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number]

// Same shape as BUSINESS_FIELD in lib/record-fields.ts. Defined here because that
// file imports this one (importing it back would be circular at load time).
const BUSINESS: FieldDef = { key: 'meta.business', label: 'Business', type: 'select', options: ['', ...BUSINESS_KEYS] }

export const SOCIAL_FORMS: Record<string, TabForm> = {
  social: {
    category: 'social', noun: 'social account', defaultStatus: 'active',
    fields: [
      { key: 'title', label: 'Handle or page name', type: 'text', required: true },
      BUSINESS,
      { key: 'meta.platform', label: 'Platform', type: 'select', required: true, options: [...SOCIAL_PLATFORMS] },
      { key: 'meta.url', label: 'Profile link (https://…)', type: 'text' },
      { key: 'meta.followers', label: 'Followers now', type: 'number' },
      { key: 'meta.goal', label: 'Follower goal', type: 'number' },
      {
        key: 'status', label: 'Status', type: 'select', options: ['active', 'planned', 'paused'],
        optionLabels: { active: 'Active', planned: 'Planned (not live yet)', paused: 'Paused' },
      },
      { key: 'notes', label: 'Notes', type: 'textarea' },
    ],
  },
}
