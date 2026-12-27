// The OOTD Gym lookbook: each picture and the pieces worn in it (product slugs).
// Pictures live in Supabase storage: shop-covers/legere/ootd/<img>.jpg

// Pictures with words come in each site language: shop-covers/legere/ootd/<lang>/<img>.jpg
import type { LLang } from './legere-text'

export const LOOK_BASE = 'https://kvmbcalpbqjxyztjkgbv.supabase.co/storage/v1/object/public/shop-covers/legere/ootd/'
const COVERS = 'https://kvmbcalpbqjxyztjkgbv.supabase.co/storage/v1/object/public/shop-covers/legere/'
/** Older product pictures that also have a copy per language: shop-covers/legere/<lang>/<name>.jpg */
const LANG_OLD = new Set(['real-cap2-20261222', 'real-leggings-20261222'])
let langImgs: Set<string> | null = null
const hasLang = (img: string) => (langImgs ??= new Set([...LOOKS.map(l => l.img), 'material'])).has(img)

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

export const LOOK_GROUPS = ['modest', 'pants', 'tops', 'cap'] as const
export type LookGroup = (typeof LOOK_GROUPS)[number]
export type Look = { img: string; group: LookGroup; items: string[] }

const J = 'zip-jacket', SK = 'skirt-overlay', LG = 'move-high-waist-leggings', MAT = 'peach-yoga-mat', TOTE = 'house-of-reva-tote', BOT = 'legere-bottle'
const BRA = 'breathe-racerback-bra', SN = 'legere-sneakers', CAP = 'inner-hijab-sport-cap'
const TANK = 'inner-tank-longline', INLS = 'inner-long-sleeve', TEE = 'oversized-tee', WIDE = 'wide-leg-pants', JOG = 'jogger-pants'
const look = (group: LookGroup, img: string, ...items: string[]): Look => ({ img, group, items })

export const LOOKS: Look[] = [
  look('modest', '03-59-52', J, SK, LG),
  look('modest', '03-56-40', J, LG, TOTE, BOT, MAT),
  look('modest', '03-57-10', J, SK, LG, MAT),
  look('modest', '03-57-21', J, LG, TOTE),
  look('modest', '03-58-06', J, SK, LG),
  look('modest', '03-58-36', J, SK, LG, MAT, TOTE),
  look('modest', '03-58-49', J, SK, LG),
  look('modest', '03-59-05', J, SK, LG, SN, MAT),
  look('modest', '03-59-24', J, SK, LG),
  look('modest', '03-59-35', J, SK, LG, SN),
  look('modest', '03-57-34', J, LG, BOT),
  look('pants', '04-02-55', JOG, WIDE, 'cargo-sport-pants', 'culotte-sport', 'straight-leg-pants', 'tapered-sweatpants', 'skirt-legging'),
  look('pants', '04-01-04', J, 'flare-pants'),
  look('pants', '04-00-09', J, 'flare-pants', TOTE),
  look('pants', '04-00-24', J, 'flare-pants'),
  look('pants', '04-00-34', J, 'flare-pants', MAT),
  look('pants', '04-00-47', J, 'flare-pants'),
  look('pants', '04-01-19', J, JOG),
  look('pants', '04-01-30', J, WIDE),
  look('pants', '04-01-45', J, 'cargo-sport-pants'),
  look('pants', '04-02-01', J, 'culotte-sport'),
  look('pants', '04-02-18', J, 'straight-leg-pants'),
  look('pants', '04-02-32', J, 'tapered-sweatpants'),
  look('pants', '04-02-44', J, 'skirt-legging'),
  look('pants', '04-03-06', JOG, WIDE, 'cargo-sport-pants', 'culotte-sport', 'straight-leg-pants', 'tapered-sweatpants', 'skirt-legging'),
  look('tops', '04-03-18', 'long-sleeve-top', JOG),
  look('tops', '04-03-31', 'half-zip-pullover', WIDE),
  look('tops', '04-03-44', 'tunic-sport', LG),
  look('tops', '04-03-59', TEE, 'cargo-sport-pants'),
  look('tops', '04-04-15', 'rashguard-top', 'straight-leg-pants'),
  look('tops', '04-04-43', 'crop-hoodie', 'tapered-sweatpants'),
  look('tops', '04-04-58', 'wrap-top', 'culotte-sport'),
  look('tops', '04-06-42', 'longline-bra', 'wrap-top', 'culotte-sport'),
  look('tops', '04-06-31', 'inner-shorts', 'skirt-legging', INLS),
  look('tops', '04-05-15', TANK, INLS, 'skirt-legging'),
  look('tops', '04-05-37', BRA, J, LG),
  look('tops', '04-06-57', BRA, J, LG),
  look('tops', '04-07-13', BRA, J, LG),
  look('tops', '04-07-24', BRA, J, LG),
  look('tops', '04-07-41', BRA, J, LG),
  look('tops', '04-05-49', INLS, TANK, JOG),
  look('tops', '04-07-52', INLS, TANK, JOG),
  look('tops', '04-08-03', INLS, TANK, JOG),
  look('tops', '04-08-27', INLS, TANK, JOG),
  look('tops', '04-08-39', INLS, TANK, JOG),
  look('tops', '04-06-04', TANK, TEE, WIDE),
  look('tops', '04-08-51', TANK, TEE, WIDE),
  look('tops', '04-09-05', TANK, TEE, WIDE),
  look('tops', '04-09-14', TANK, TEE, WIDE),
  look('tops', '04-09-26', TANK, TEE, WIDE),
  look('cap', '03-51-46', CAP, J, LG),
  look('cap', '03-53-04', CAP, J, LG),
  look('cap', '03-52-34', CAP, J, LG),
  look('cap', '03-52-49', CAP, J, LG),
  look('cap', '04-06-18', CAP, J, LG),
]

/** The four looks on the home page. */
export const HOME_LOOKS = ['03-59-52', '04-02-55', '04-03-31', '03-51-46']

/** Packaging and fabric pictures for the About page, in order. Text is in the language files (det_items). */
export const DETAIL_IMGS = ['material', 'pk-box', 'pk-hangtag', 'pk-label', 'pk-tissue', 'pk-card', 'unboxing']
