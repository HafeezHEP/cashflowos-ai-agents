import 'server-only'
import { cookies } from 'next/headers'
import { BIZ_COOKIE, BUSINESS_SCOPED, isBusinessKey, type BusinessView } from './business-names'

export * from './business-names'

/** The business picked in the top switcher ('all' outside a page request, e.g. crons and the bot). */
export async function currentBusiness(): Promise<BusinessView> {
  try {
    const v = (await cookies()).get(BIZ_COOKIE)?.value
    return isBusinessKey(v) ? v : 'all'
  } catch {
    return 'all'
  }
}

/** Does this row show when `biz` is picked? Company-wide categories always do. */
export function inBusiness(r: { category: string | null; meta: Record<string, any> }, biz: BusinessView): boolean {
  if (biz === 'all') return true
  if (!(BUSINESS_SCOPED as readonly string[]).includes(r.category ?? '')) return true
  return r.meta?.business === biz
}
