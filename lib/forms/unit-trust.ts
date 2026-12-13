import type { TabForm } from '../record-fields'

// Add / Edit forms for the Unit Trust tab(s). Merged into RECORD_FORMS (lib/record-fields.ts).
// Intentionally empty: holdings, licences and CPD are saved by the tab's own server
// actions (app/_actions/unit-trust.ts), because a sale also creates a customer and a
// Cash In commission row, and a licence also creates renewal reminders.
export const UT_FORMS: Record<string, TabForm> = {}
