// Who a shop product is for, worked out from its slug and kind (no extra field to fill in).
import type { Product } from '@/lib/shop'
import type { Text } from '@/lib/shop-text'

export const AUDIENCES = ['planners', 'business', 'kids', 'teachers', 'bundles'] as const
export type Audience = (typeof AUDIENCES)[number]

const TEACH = /(classroom|bilik-darjah|market-day|pasar-kelas|maths|matematik|english-year|science|sains|teacher-mega|mega-guru)/
const BIZ = /(untung-penjual|peniaga-makanan|urus-homestay|tuntut-bayaran)/
const PLAN = /(budget|planner|savings|debt|perancang|mohon-kerja)/

/** The main group a product belongs to (bundles also count in their own group). */
export function audienceOf(p: Pick<Product, 'slug'>): Exclude<Audience, 'bundles'> {
  if (TEACH.test(p.slug)) return 'teachers'
  if (BIZ.test(p.slug)) return 'business'
  if (PLAN.test(p.slug)) return 'planners'
  return 'kids'
}

export const inAudience = (p: Pick<Product, 'slug' | 'kind'>, a: Audience) =>
  a === 'bundles' ? p.kind === 'bundle' : audienceOf(p) === a

export const audienceText = (a: Audience, t: Text) =>
  ({
    business: [t.aud_business, t.aud_business_d],
    teachers: [t.aud_teachers, t.aud_teachers_d],
    kids: [t.aud_kids, t.aud_kids_d],
    planners: [t.aud_planners, t.aud_planners_d],
    bundles: [t.aud_bundles, t.aud_bundles_d],
  })[a]

/** Matches a search box query against both titles and short texts. */
export function matchesQuery(p: Product, q: string) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const hay = `${p.title} ${p.titleMs} ${p.short} ${p.shortMs} ${p.slug}`.toLowerCase()
  return words.every(w => hay.includes(w))
}
