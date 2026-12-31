// Légère's pictures: the OOTD Gym lookbook, and the product and About pictures in Supabase
// storage (shop-covers/legere/…).

// Pictures with words come in each site language: shop-covers/legere/ootd/<lang>/<img>.jpg
import type { LLang } from './legere-text'

export const LOOK_BASE = 'https://kvmbcalpbqjxyztjkgbv.supabase.co/storage/v1/object/public/shop-covers/legere/ootd/'
const COVERS = 'https://kvmbcalpbqjxyztjkgbv.supabase.co/storage/v1/object/public/shop-covers/legere/'
/** Older product pictures that also have a copy per language: shop-covers/legere/<lang>/<name>.jpg */
const LANG_OLD = new Set(['real-cap2-20261222', 'real-leggings-20261222', 'cap-20261231', 'leggings-20261231'])
let langImgs: Set<string> | null = null
const hasLang = (img: string) => (langImgs ??= new Set([...POSTERS, DETAIL_IMGS[0]])).has(img)

/** A look picture; pass lang to get the copy whose words match the page language. */
export const lookSrc = (img: string, lang?: LLang) => (lang && hasLang(img) ? `${LOOK_BASE}${lang}/${img}.jpg` : `${LOOK_BASE}${img}.jpg`)

/** A product picture URL, swapped for its copy in the page language when one exists. */
export function langImage(url: string, lang: LLang): string {
  if (url.startsWith(LOOK_BASE)) {
    const img = url.slice(LOOK_BASE.length).replace(/\.jpg$/, '')
    return hasLang(img) ? `${LOOK_BASE}${lang}/${img}.jpg` : url
  }
  if (url.startsWith(COVERS)) {
    const name = url.slice(COVERS.length).replace(/\.jpg$/, '')
    return LANG_OLD.has(name) ? `${COVERS}${lang}/${name}.jpg` : url
  }
  return url
}

/** Products with pictures from every side: shop-covers/legere/turn/<file>-<side>.jpg. `all` keeps the main picture (every colour) first. */
export type TurnSide = 'front' | 'side' | 'back'
export const TURN: Record<string, { file: string; sides: TurnSide[]; all: boolean }> = {
  'breathe-racerback-bra': { file: 'racerback', sides: ['front', 'back'], all: false },
  'legere-trucker-cap': { file: 'cap', sides: ['front', 'side', 'back'], all: true },
}
export const turnSrc = (file: string, side: TurnSide) => `${COVERS}turn/${file}-${side}.jpg`


/** The lookbook: the 12 best looks and the pieces worn in each. Clean photos, no words: public/legere/looks/<img>.jpg */
export type Look = { img: string; items: string[] }
const J = 'zip-jacket', LG = 'move-high-waist-leggings', MAT = 'peach-yoga-mat', TOTE = 'house-of-reva-tote'
const TANK = 'inner-tank-longline', INLS = 'inner-long-sleeve', JOG = 'jogger-pants'
export const LOOKS: Look[] = [
  { img: 'stretch', items: [J, 'skirt-overlay', LG] },
  { img: 'tunic', items: ['tunic-sport', LG, MAT] },
  { img: 'cap', items: ['inner-hijab-sport-cap', J, LG] },
  { img: 'flare', items: [J, 'flare-pants', TOTE] },
  { img: 'cargo', items: [J, 'cargo-sport-pants', TOTE] },
  { img: 'window', items: [J, TOTE] },
  { img: 'halfzip', items: ['half-zip-pullover', 'wide-leg-pants'] },
  { img: 'hoodie', items: ['crop-hoodie', 'tapered-sweatpants', 'legere-sneakers'] },
  { img: 'jacket', items: ['breathe-racerback-bra', J, LG, MAT] },
  { img: 'sagejog', items: [TANK, INLS, JOG, MAT] },
  { img: 'mochapeach', items: [TANK, INLS, JOG] },
  { img: 'inner', items: [TANK, INLS, JOG] },
]
export const lookPhoto = (img: string) => `/legere/looks/${img}.jpg`

/** Older posters with words that have a copy per language (still the main picture of some pieces). */
const POSTERS = '03-59-52 03-56-40 03-57-10 03-57-21 03-58-06 03-58-36 03-58-49 03-59-05 03-59-24 03-59-35 03-57-34 04-02-55 04-01-04 04-00-09 04-00-24 04-00-34 04-00-47 04-01-19 04-01-30 04-01-45 04-02-01 04-02-18 04-02-32 04-02-44 04-03-06 04-03-18 04-03-31 04-03-44 04-03-59 04-04-15 04-04-43 04-04-58 04-06-42 04-06-31 04-05-15 04-05-37 04-06-57 04-07-13 04-07-24 04-07-41 04-05-49 04-07-52 04-08-03 04-08-27 04-08-39 04-06-04 04-08-51 04-09-05 04-09-14 04-09-26 03-51-46 03-53-04 03-52-34 03-52-49 04-06-18'.split(' ')

/** Packaging and fabric pictures for the About page, in order. Text is in the language files (det_items). */
export const DETAIL_IMGS = ['material-20261231', 'pk-box', 'pk-hangtag', 'pk-label', 'pk-tissue', 'pk-card', 'unboxing']
