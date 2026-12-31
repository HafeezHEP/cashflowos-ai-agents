// Légère Wear: fit, support, coverage and care for each product (by slug).
// Shown on the product page and used by the shop filters. Plain data: safe for the browser.
// The words for each value are in lib/legere-text-plus.ts.

export type Fit = 'snug' | 'regular' | 'relaxed'
export type Support = 'low' | 'medium' | 'high'
/** Coverage tags a modest shopper filters by. */
export const COVERS = ['hijab', 'sleeves', 'hips', 'full', 'loose'] as const
export type Cover = (typeof COVERS)[number]
export type Care = 'stretch' | 'cap' | 'cotton' | 'bottle' | 'mat' | 'sneaker' | 'towel'
export const SUPPORTS: Support[] = ['low', 'medium', 'high']

export type Attrs = { fit?: Fit; support?: Support; cover?: Cover[]; care?: Care }

const A: Record<string, Attrs> = {
  'ruang-wear-set': { fit: 'snug', support: 'medium', cover: ['full'], care: 'stretch' },
  'breathe-sports-bra': { fit: 'snug', support: 'medium', care: 'stretch' },
  'breathe-racerback-bra': { fit: 'snug', support: 'medium', care: 'stretch' },
  'breathe-front-zip-bra': { fit: 'snug', support: 'medium', care: 'stretch' },
  'full-gym-set': { fit: 'snug', support: 'medium', cover: ['full'], care: 'stretch' },
  'move-high-waist-leggings': { fit: 'snug', cover: ['full'], care: 'stretch' },
  'peach-yoga-mat': { care: 'mat' },
  'legere-bottle': { care: 'bottle' },
  'house-of-reva-tote': { care: 'cotton' },
  'legere-trucker-cap': { care: 'cap' },
  'inner-hijab-sport-cap': { cover: ['hijab'], care: 'cap' },
  'zip-jacket': { fit: 'regular', cover: ['sleeves', 'hijab'], care: 'stretch' },
  'skirt-overlay': { fit: 'relaxed', cover: ['hips'], care: 'stretch' },
  'flare-pants': { fit: 'regular', cover: ['full'], care: 'stretch' },
  'jogger-pants': { fit: 'relaxed', cover: ['full', 'loose'], care: 'stretch' },
  'wide-leg-pants': { fit: 'relaxed', cover: ['full', 'loose'], care: 'stretch' },
  'cargo-sport-pants': { fit: 'relaxed', cover: ['full', 'loose'], care: 'stretch' },
  'culotte-sport': { fit: 'relaxed', cover: ['loose'], care: 'stretch' },
  'straight-leg-pants': { fit: 'regular', cover: ['full'], care: 'stretch' },
  'tapered-sweatpants': { fit: 'relaxed', cover: ['full'], care: 'stretch' },
  'skirt-legging': { fit: 'regular', cover: ['full', 'hips'], care: 'stretch' },
  'long-sleeve-top': { fit: 'snug', cover: ['sleeves'], care: 'stretch' },
  'half-zip-pullover': { fit: 'regular', cover: ['sleeves', 'hijab'], care: 'stretch' },
  'tunic-sport': { fit: 'relaxed', cover: ['hips', 'loose'], care: 'stretch' },
  'oversized-tee': { fit: 'relaxed', cover: ['loose'], care: 'stretch' },
  'rashguard-top': { fit: 'snug', cover: ['sleeves'], care: 'stretch' },
  'crop-hoodie': { fit: 'relaxed', cover: ['sleeves'], care: 'stretch' },
  'wrap-top': { fit: 'regular', cover: ['sleeves'], care: 'stretch' },
  'inner-tank-longline': { fit: 'snug', care: 'stretch' },
  'inner-long-sleeve': { fit: 'snug', cover: ['sleeves'], care: 'stretch' },
  'inner-shorts': { fit: 'snug', care: 'stretch' },
  'longline-bra': { fit: 'snug', support: 'low', care: 'stretch' },
  'legere-sneakers': { care: 'sneaker' },
  'legere-gym-towel': { care: 'towel' },
}

export const attrsOf = (slug: string): Attrs => A[slug] || {}
