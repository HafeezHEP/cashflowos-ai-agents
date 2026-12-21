import 'server-only'
import { FALLBACK_RATES, type Rates } from './legere'

/**
 * Today's exchange rates from RM, for Rupiah prices, the "≈" prices shown abroad and the books.
 * Free feed from ExchangeRate-API (updates daily, credit link shown on the site);
 * cached for 12 hours. If it is down, the fixed rates in lib/legere.ts are used.
 */
export async function lwRates(): Promise<Rates> {
  try {
    const r = await fetch('https://open.er-api.com/v6/latest/MYR', { next: { revalidate: 43200 } })
    const j = await r.json()
    if (j?.result !== 'success' || !j.rates) return FALLBACK_RATES
    const out: Rates = {}
    for (const k of Object.keys(FALLBACK_RATES) as (keyof Rates)[]) {
      const v = Number(j.rates[k])
      out[k] = v > 0 ? v : FALLBACK_RATES[k]
    }
    return out
  } catch {
    return FALLBACK_RATES
  }
}
