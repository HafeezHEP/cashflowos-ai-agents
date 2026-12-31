// Légère Wear — House of REVA. Catalogue, countries & currencies, shipping and the
// studio's classes. Products are records (category 'lw_product', business 'store');
// studio bookings are 'lw_booking'. Plain data + small helpers: no server-only imports.

/** Countries we sell to. 'INTL' = everywhere else (shipped from Malaysia, shown in US$). */
export type Country = 'ID' | 'MY' | 'SG' | 'BN' | 'AE' | 'SA' | 'INTL'
export const COUNTRY_LIST: Country[] = ['ID', 'MY', 'SG', 'BN', 'AE', 'SA', 'INTL']
export const COUNTRY_COOKIE = 'lw_country'
export const asCountry = (v: unknown): Country | null => ((COUNTRY_LIST as unknown[]).includes(v) ? (v as Country) : null)
/** A visitor's country from their IP (two-letter code): one we list, else "rest of the world". */
export const countryFromIp = (v: string | null | undefined): Country | null =>
  !v || !/^[A-Z]{2}$/.test(v) ? null : asCountry(v) ?? 'INTL'
/** Shipped from Malaysia, charged in RM, with the local currency shown as a guide. */
export const isAbroad = (c: Country) => c !== 'ID' && c !== 'MY'
/** The address needs a state (MY, ID) or, for the rest of the world, the country's name. */
export const needsState = (c: Country) => c === 'MY' || c === 'ID' || c === 'INTL'

/** Which side of the partnership sells to a country (and so whose Xendit account is paid). */
export const SELLER: Record<Country, 'id' | 'my'> = { ID: 'id', MY: 'my', SG: 'my', BN: 'my', AE: 'my', SA: 'my', INTL: 'my' }
/** The company behind Légère Wear, as registered with SSM (shown in the footer, policies and terms). */
export const COMPANY = {
  name: 'High End Point Sdn Bhd', ssm: '202401027256 (1573105-H)',
  address: 'B-03-01, Pangsapuri Seri Angsana, Persiaran Lestari Putra 3, Taman Lestari Putra, 43300 Seri Kembangan, Selangor, Malaysia',
  phone: '+60 11-2690 0567', wa: '601126900567',
}
/** WhatsApp chat number per seller (digits only). Indonesia: Afrilla's number goes here; until then it uses the Malaysian one. */
export const WA_ID = '6281262838482' // Afrilla, Indonesia
export const waFor = (c: Country) => (SELLER[c] === 'id' && WA_ID ? WA_ID : COMPANY.wa)
/** Sports bra measurements in cm (flat, ±1 cm): front length, back length, strap width. */
export const BRA_CHART = { sizes: ['S', 'M', 'L', 'XL'], rows: [[28, 29, 30, 31], [27, 28, 29, 30], [4.5, 4.5, 5, 5]] }
/** The coming modest collection: shown on the home and shop pages, not sold yet (no product records). */
export const FLAG: Record<Country, string> = { ID: '🇮🇩', MY: '🇲🇾', SG: '🇸🇬', BN: '🇧🇳', AE: '🇦🇪', SA: '🇸🇦', INTL: '🌍' }
export type Currency = 'IDR' | 'MYR' | 'SGD' | 'BND' | 'AED' | 'SAR' | 'USD'
export const CURRENCY: Record<Country, Currency> = { ID: 'IDR', MY: 'MYR', SG: 'SGD', BN: 'BND', AE: 'AED', SA: 'SAR', INTL: 'USD' }
/** First language for a visitor from each country (they can switch). */
export const COUNTRY_LANG: Record<Country, 'id' | 'ms' | 'en'> = { ID: 'id', MY: 'ms', SG: 'en', BN: 'ms', AE: 'en', SA: 'en', INTL: 'en' }

/** Foreign currency per 1 RM. Live rates replace these (lib/legere-rates.ts); these are the fallback. */
export type Rates = Partial<Record<Currency, number>>
export const FALLBACK_RATES: Rates = { IDR: 4400, SGD: 0.31, BND: 0.31, AED: 0.88, SAR: 0.9, USD: 0.24 }
/** Rupiah price = the RM price at today's rate, to the nearest Rp 1.000. */
export const idrFromMyr = (myr: number, rates: Rates) => Math.round((myr * (rates.IDR ?? FALLBACK_RATES.IDR!)) / 1000) * 1000
/** Rupiah back to RM, for the dashboard and the books. */
export const myrFromIdr = (idr: number, rates: Rates) => Math.round((idr / (rates.IDR ?? FALLBACK_RATES.IDR!)) * 100) / 100

export const fmtIDR = (n: number) => 'Rp ' + Math.round(n).toLocaleString('id-ID')
export const fmtMYR = (n: number) => 'RM ' + (Number.isInteger(n) ? n : n.toFixed(2))
const SYMBOL: Partial<Record<Currency, string>> = { SGD: 'S$ ', BND: 'B$ ', AED: 'AED ', SAR: 'SAR ', USD: 'US$ ' }
export const fmtForeign = (n: number, cur: Currency) => (SYMBOL[cur] || cur + ' ') + Math.round(n)

/** The price a visitor sees: { main, note }. Abroad gets "≈ S$ 22" with the RM charge as a note. */
export function priceFor(p: { idr: number; myr: number }, c: Country, rates: Rates = FALLBACK_RATES): { main: string; note?: string } {
  if (c === 'ID') return { main: fmtIDR(p.idr) }
  if (c === 'MY') return { main: fmtMYR(p.myr) }
  const cur = CURRENCY[c]
  const rate = rates[cur] ?? FALLBACK_RATES[cur] ?? 0
  return { main: '≈ ' + fmtForeign(p.myr * rate, cur), note: fmtMYR(p.myr) }
}

// ---- Before launch: no prices, no bag, no bookings; only "Notify me" (the waitlist). Set to false to open the shop.
export const PRE_LAUNCH = true
/** "Only a few left" shows when this many or fewer are in stock. */
export const FEW_LEFT = 3

// ---- Shipping (flat rates; change here, later from the dashboard) ----------------
export const SHIPPING = {
  ID: { fee: 20000, freeOver: 1450000, toteOver: 1500000 },              // Rupiah, ships from Pematangsiantar
  MY_WEST: { fee: 8, freeOver: 330, toteOver: 399 },             // RM, ships from Malaysia
  MY_EAST: { fee: 15, freeOver: 330, toteOver: 399 },
  ABROAD: { SG: 30, BN: 35, AE: 70, SA: 70, INTL: 90 } as Record<string, number>, // RM flat, ships from Malaysia
} as const

// ---- Products ---------------------------------------------------------------------
export const KINDS = ['set', 'top', 'bottom', 'accessory'] as const
export type Kind = (typeof KINDS)[number]
export type Shape = 'set' | 'bra' | 'leggings' | 'mat' | 'bottle' | 'tote' | 'gift'
export type Colour = { key: string; hex: string; name: { en: string; ms: string; id: string } }

export const COLOURS: Record<string, Colour> = {
  sage: { key: 'sage', hex: '#8FA998', name: { en: 'Sage', ms: 'Sage', id: 'Sage' } },
  peach: { key: 'peach', hex: '#E8B4A0', name: { en: 'Peach', ms: 'Pic', id: 'Peach' } },
  mocha: { key: 'mocha', hex: '#6B4E3D', name: { en: 'Mocha', ms: 'Moka', id: 'Mocha' } },
  gold: { key: 'gold', hex: '#C8A87C', name: { en: 'Gold Beige', ms: 'Beige Emas', id: 'Gold Beige' } },
  black: { key: 'black', hex: '#1F1D1B', name: { en: 'Black', ms: 'Hitam', id: 'Hitam' } },
  off: { key: 'off', hex: '#E9E2D6', name: { en: 'Off-white', ms: 'Putih gading', id: 'Off-white' } },
  steel: { key: 'steel', hex: '#B9B6B0', name: { en: 'Steel & gold', ms: 'Keluli & emas', id: 'Steel & gold' } },
}

export type L3 = { en: string; ms: string; id: string }
export type LwProduct = {
  id: number
  slug: string
  status: 'live' | 'hidden'
  name: L3
  desc: L3
  kind: Kind
  shape: Shape
  colours: string[]           // keys of COLOURS
  sizes: string[]             // [] = one size
  idr: number
  myr: number
  comingSoon: boolean         // true until stock is in: "Notify me" instead of "Add to cart"
  details: { en: string[]; ms: string[]; id: string[] } // fabric, size, care: shown as a list on the product page
  chart?: 'bra'               // show the sports-bra measurement chart
  featured: boolean
  sample: boolean
  image?: string              // a real photo later; drawn cover until then
  stock: { id: Record<string, number>; my: Record<string, number> } // "colour|size" → count
  /** A gift set: one of each of these leaves the shelf. No colour = the colour the buyer picked. */
  bundle?: { id: number; colour?: string }[]
  /** A mix-and-match set: the buyer picks one of these tops and the bottom, each in its own colour and size. */
  mix?: { tops: { id: number; name: L3 }[]; bottom: number }
}

const l3 = (v: any, fb = ''): L3 => ({ en: String(v?.en ?? fb), ms: String(v?.ms ?? v?.en ?? fb), id: String(v?.id ?? v?.en ?? fb) })

export function toLwProduct(r: { id: number; title: string; status: string; amount: number; meta: Record<string, any> | null }): LwProduct {
  const m = r.meta || {}
  return {
    id: r.id,
    slug: String(m.slug || r.id),
    status: r.status === 'live' ? 'live' : 'hidden',
    name: l3(m.name, r.title),
    desc: l3(m.desc),
    kind: (KINDS as readonly string[]).includes(m.kind) ? m.kind : 'accessory',
    shape: (['set', 'bra', 'leggings', 'mat', 'bottle', 'tote', 'gift'] as const).includes(m.shape) ? m.shape : 'tote',
    colours: Array.isArray(m.colours) ? m.colours.filter((c: string) => COLOURS[c]) : [],
    sizes: Array.isArray(m.sizes) ? m.sizes.map(String) : [],
    idr: Number(m.idr) || 0,
    myr: Number(m.myr ?? r.amount) || 0,
    comingSoon: m.coming_soon !== false,
    details: (() => { const a = (v: any) => (Array.isArray(v) ? v.map(String) : []); const en = a(m.details?.en); return { en, ms: a(m.details?.ms).length ? a(m.details?.ms) : en, id: a(m.details?.id).length ? a(m.details?.id) : en } })(),
    chart: m.chart === 'bra' ? 'bra' : undefined,
    featured: !!m.featured,
    sample: !!m.sample,
    image: typeof m.image === 'string' ? m.image : undefined,
    stock: { id: m.stock?.id || {}, my: m.stock?.my || {} },
    bundle: Array.isArray(m.bundle) && m.bundle.length ? m.bundle.map((b: any) => ({ id: Number(b.id), colour: b.colour ? String(b.colour) : undefined })) : undefined,
    mix: Array.isArray(m.mix?.tops) && m.mix.tops.length && m.mix.bottom ? { tops: m.mix.tops.map((x: any) => ({ id: Number(x.id), name: l3(x.name) })), bottom: Number(m.mix.bottom) } : undefined,
  }
}

/** What one piece takes off the shelf: itself, or each item in a gift set. */
export type StockPart = { id: number; key: string }
export const stockParts = (p: LwProduct, colour: string, size: string): StockPart[] => {
  if (p.mix) { const x = parseMix(colour, size); return x ? [{ id: x.top, key: stockKey(x.topColour, x.topSize) }, { id: p.mix.bottom, key: stockKey(x.bottomColour, x.bottomSize) }] : [] }
  return p.bundle ? p.bundle.map(b => ({ id: b.id, key: stockKey(b.colour ?? colour, '') })) : [{ id: p.id, key: stockKey(colour, size) }]
}

/** A mix-and-match set line: colour "946.sage+peach" (top id, top colour + bottom colour), size "M+L". */
export const mixColour = (top: number, topColour: string, bottomColour: string) => `${top}.${topColour}+${bottomColour}`
export function parseMix(colour: string, size: string) {
  const c = /^(\d+)\.([a-z]+)\+([a-z]+)$/.exec(colour || ''); const z = /^([A-Z]{1,3})\+([A-Z]{1,3})$/.exec(size || '')
  return c && z ? { top: Number(c[1]), topColour: c[2], bottomColour: c[3], topSize: z[1], bottomSize: z[2] } : null
}
/** "Cross-Back · Sage M + Leggings · Peach L", in the buyer's language. */
export function mixLabel(p: LwProduct, products: LwProduct[], colour: string, size: string): L3 | null {
  const x = p.mix && parseMix(colour, size); if (!x || !p.mix) return null
  const top = p.mix.tops.find(t => t.id === x.top); const bottom = products.find(b => b.id === p.mix!.bottom)
  if (!top) return null
  const one = (k: keyof L3) => `${top.name[k]} · ${COLOURS[x.topColour]?.name[k] || x.topColour} ${x.topSize} + ${bottom?.name[k] || ''} · ${COLOURS[x.bottomColour]?.name[k] || x.bottomColour} ${x.bottomSize}`
  return { en: one('en'), ms: one('ms'), id: one('id') }
}

/** Gift sets keep no stock of their own: as many as their scarcest item allows. */
export function withBundleStock(products: LwProduct[]): LwProduct[] {
  const left = (side: 'id' | 'my', x: StockPart) => Number(products.find(p => p.id === x.id)?.stock[side]?.[x.key] ?? 0)
  const count = (p: LwProduct, side: 'id' | 'my') =>
    Object.fromEntries(p.colours.map(c => [stockKey(c, ''), Math.min(...stockParts(p, c, '').map(x => left(side, x)))]))
  return products.map(p => (p.bundle ? { ...p, stock: { id: count(p, 'id'), my: count(p, 'my') } } : p))
}

// ---- Studio (Pematangsiantar, times in WIB = UTC+7) ---------------------------------
export type OfferKey = 'dropin' | 'pack5' | 'pack10' | 'monthly' | 'ringan'
export type Offer = { key: OfferKey; idr: number; needsSlot: boolean; capacity: number; visits?: number; validDays?: number }
export const OFFERS: Offer[] = [
  { key: 'dropin', idr: 50000, needsSlot: true, capacity: 2 },
  { key: 'pack5', idr: 225000, needsSlot: false, capacity: 0, visits: 5, validDays: 60 },
  { key: 'pack10', idr: 400000, needsSlot: false, capacity: 0, visits: 10, validDays: 60 },
  { key: 'monthly', idr: 350000, needsSlot: false, capacity: 0, validDays: 30 },
  { key: 'ringan', idr: 35000, needsSlot: true, capacity: 1 },
]
export const offerOf = (k: unknown) => OFFERS.find(o => o.key === k) || null
export const SLOTS = ['07:00', '09:00', '17:00', '19:00'] as const
export const BOOK_AHEAD_DAYS = 14
/** Mats in Ruang Gerak (drop-in) and seats in Ruang Ringan are counted separately. */
export const spaceOf = (k: OfferKey) => (k === 'ringan' ? 'ringan' : 'gerak')

/** Today in Indonesia (WIB) as YYYY-MM-DD, and the bookable dates (Mon–Sat). */
export function wibToday(now = Date.now()): string {
  return new Date(now + 7 * 3_600_000).toISOString().slice(0, 10)
}
export function bookableDates(now = Date.now()): string[] {
  const out: string[] = []
  for (let i = 0; i <= BOOK_AHEAD_DAYS; i++) {
    const d = new Date(now + 7 * 3_600_000 + i * 86_400_000)
    if (d.getUTCDay() === 0) continue // closed on Sunday
    out.push(d.toISOString().slice(0, 10))
  }
  return out
}
/** A slot that already started (WIB) can't be booked. */
export function slotPassed(date: string, slot: string, now = Date.now()): boolean {
  return Date.parse(`${date}T${slot}:00+07:00`) <= now
}

// ---- Orders ---------------------------------------------------------------------------
export const MY_EAST_STATES = ['Sabah', 'Sarawak', 'Labuan']
export const MY_STATES = ['Johor', 'Kedah', 'Kelantan', 'Kuala Lumpur', 'Labuan', 'Melaka', 'Negeri Sembilan', 'Pahang', 'Perak', 'Perlis', 'Pulau Pinang', 'Putrajaya', 'Sabah', 'Sarawak', 'Selangor', 'Terengganu']
export const ORDER_STATUSES = ['pending', 'paid', 'packed', 'shipped', 'delivered', 'expired', 'cancelled'] as const
export type CartLine = { id: number; colour: string; size: string; qty: number }
export const CART_KEY = 'lw_cart'
export const stockKey = (colour: string, size: string) => `${colour || '-'}|${size || '-'}`
/** The shelf places an order line used (gift sets remember theirs on the order). */
export const lineParts = (l: { id: number; colour: string; size: string; parts?: StockPart[] }): StockPart[] =>
  Array.isArray(l.parts) && l.parts.length ? l.parts : [{ id: l.id, key: stockKey(l.colour, l.size) }]
export const isRefLW = (s: unknown): s is string => typeof s === 'string' && /^L[WB][A-Z0-9]{10}$/.test(s)

export type Quote = {
  side: 'id' | 'my'; currency: 'IDR' | 'MYR'
  lines: { id: number; slug: string; name: string; colour: string; size: string; qty: number; unit: number; total: number; parts?: StockPart[]; opt?: L3 }[]
  subtotal: number; shipping: number; total: number; freeTote: boolean; problems: string[]
  soon?: boolean // preview: the bag holds pieces that are not on sale yet
  /** Money off (already taken out of total): the bigger of "top + bottom 10%" and the waitlist 15%. */
  discount: number; discountKind?: 'set' | 'code'
}

// ---- Launch offers -----------------------------------------------------------------
/** Any top + any bottom in the same bag: this much off that pair. Sets (already cheaper) don't count. */
export const SET_OFF = 0.1
/** The waitlist's personal first-order code. Never added to the set discount: the bigger one wins. */
export const CODE_OFF = 0.15
export const isLwCode = (s: unknown): s is string => typeof s === 'string' && /^REVA-[A-Z0-9]{6}$/.test(s)

/** Price a cart for a country: checks each line against the catalogue and the seller's stock. */
export function quoteCart(cart: CartLine[], products: LwProduct[], country: Country, myEast = false, preview = false, opts: { code?: boolean } = {}): Quote {
  const side = SELLER[country]
  const currency = side === 'id' ? 'IDR' : 'MYR'
  const problems: string[] = []
  const lines: Quote['lines'] = []
  const tops: number[] = [], bottoms: number[] = [] // unit prices, for the top + bottom pairs
  const taken: Record<string, number> = {} // already in this bag, so a cap and a gift set can't share the last cap
  let soon = false // preview only: coming-soon pieces are priced but can't be paid for
  for (const c of cart.slice(0, 20)) {
    const p = products.find(x => x.id === c.id && x.status === 'live')
    const qty = Math.max(1, Math.min(10, Math.floor(Number(c.qty) || 1)))
    if (!p) { problems.push('gone'); continue }
    const notYet = p.comingSoon || !p.myr // no price set yet: never sell it for 0
    if (notYet && !preview) { problems.push(`soon:${p.slug}`); continue }
    if (notYet) soon = true
    let opt: L3 | undefined
    if (p.mix) {
      const x = parseMix(c.colour, c.size); const top = x && products.find(y => y.id === x.top); const bottom = products.find(y => y.id === p.mix!.bottom)
      const fits = (q: LwProduct | undefined, col: string, sz: string) => !!q && q.colours.includes(col) && q.sizes.includes(sz)
      if (!x || !p.mix.tops.some(t => t.id === x.top) || !fits(top || undefined, x.topColour, x.topSize) || !fits(bottom, x.bottomColour, x.bottomSize)) { problems.push(`option:${p.slug}`); continue }
      opt = mixLabel(p, products, c.colour, c.size) || undefined
    } else {
      if (p.colours.length && !p.colours.includes(c.colour)) { problems.push(`option:${p.slug}`); continue }
      if (p.sizes.length && !p.sizes.includes(c.size)) { problems.push(`option:${p.slug}`); continue }
    }
    const parts = stockParts(p, c.colour, c.size)
    const slot = (x: StockPart) => `${x.id}|${x.key}`
    const left = (x: StockPart) => Number(products.find(y => y.id === x.id)?.stock[side]?.[x.key] ?? 0) - (taken[slot(x)] || 0)
    if (!p.comingSoon && parts.some(x => left(x) < qty)) { problems.push(`stock:${p.slug}`); continue }
    for (const x of parts) taken[slot(x)] = (taken[slot(x)] || 0) + qty
    const unit = side === 'id' ? p.idr : p.myr
    if (p.kind === 'top' || p.kind === 'bottom') for (let i = 0; i < qty; i++) (p.kind === 'top' ? tops : bottoms).push(unit)
    lines.push({ id: p.id, slug: p.slug, name: p.name.en, colour: c.colour, size: c.size, qty, unit, total: unit * qty, parts: p.bundle || p.mix ? parts : undefined, opt })
  }
  const subtotal = lines.reduce((s, l) => s + l.total, 0)
  const round = (n: number) => (currency === 'IDR' ? Math.round(n) : Math.round(n * 100) / 100)
  // Pair the dearest top with the dearest bottom, and so on: 10% off each pair.
  tops.sort((a, b) => b - a); bottoms.sort((a, b) => b - a)
  let paired = 0
  for (let i = 0; i < Math.min(tops.length, bottoms.length); i++) paired += tops[i] + bottoms[i]
  const setSave = round(paired * SET_OFF)
  const codeSave = opts.code ? round(subtotal * CODE_OFF) : 0
  const discount = Math.max(setSave, codeSave)
  const discountKind = discount <= 0 ? undefined : codeSave >= setSave ? 'code' as const : 'set' as const
  const goods = subtotal - discount // free shipping and the free tote go by what is paid for the goods
  let shipping = 0
  let freeTote = false
  if (country === 'ID') { shipping = goods >= SHIPPING.ID.freeOver ? 0 : SHIPPING.ID.fee; freeTote = goods >= SHIPPING.ID.toteOver }
  else if (country === 'MY') { const r = myEast ? SHIPPING.MY_EAST : SHIPPING.MY_WEST; shipping = goods >= r.freeOver ? 0 : r.fee; freeTote = goods >= r.toteOver }
  else shipping = SHIPPING.ABROAD[country] ?? SHIPPING.ABROAD.INTL
  if (!lines.length) shipping = 0
  return { side, currency, lines, subtotal: round(subtotal), shipping: round(shipping), total: round(goods + shipping), freeTote, problems, soon, discount, discountKind }
}
