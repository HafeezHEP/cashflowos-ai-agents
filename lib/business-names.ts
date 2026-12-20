// Plain (no server code) so browser components can import it too.
// Each business-owned record carries meta.business = one of these keys.
// Rows with no business are "General" and only show under "All businesses".

export const BUSINESS_KEYS = ['digital', 'unit_trust', 'store'] as const
export type BusinessKey = (typeof BUSINESS_KEYS)[number]
export type BusinessView = BusinessKey | 'all'

/** Placeholder names until the Admin renames them (Admin → Businesses). */
export const DEFAULT_BUSINESS_NAMES: Record<BusinessKey, string> = {
  digital: 'Digital Products',
  unit_trust: 'Unit Trust',
  store: 'Store',
}

export const BIZ_COOKIE = 'hep_biz'

export const isBusinessKey = (v: unknown): v is BusinessKey =>
  typeof v === 'string' && (BUSINESS_KEYS as readonly string[]).includes(v)

/**
 * Categories that belong to one business and follow the switcher. Everything
 * else (staff, leave, attendance, claims, hiring, payroll, documents, reminders)
 * is company-wide and always shows.
 */
export const BUSINESS_SCOPED = ['cash_in', 'cash_out', 'lead', 'customer', 'content', 'invoice', 'appointment', 'product', 'po', 'task', 'social', 'social_stat', 'website', 'traffic', 'holding', 'shop_product', 'shop_order', 'lw_product', 'lw_order', 'lw_booking'] as const
