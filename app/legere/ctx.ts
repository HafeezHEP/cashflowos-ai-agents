import 'server-only'
import { cookies, headers } from 'next/headers'
import { asLLang, LLANG_COOKIE, LTEXT, type LLang, type LAll } from '@/lib/legere-text'
import { asCountry, countryFromIp, COUNTRY_COOKIE, COUNTRY_LANG, type Country } from '@/lib/legere'

/** True on the brand's own address (legerewear.com, www., or a preview host with "legere" in it). */
export const isLegereHost = (host: string) => /(^|\.)legerewear\.|^legere\./.test(host.toLowerCase())

/**
 * Language, country and link prefix for Légère pages.
 * Country: the visitor's pick (cookie), else where they are (Vercel's IP country), else Malaysia.
 * Language: the one in the address (/en, /ms, /id; links then keep it), else the visitor's pick, else the country's language (ID → Indonesian, MY/BN → Malay, others → English).
 */
export async function legereCtx(): Promise<{ lang: LLang; t: LAll; pre: string; country: Country }> {
  const [c, h] = await Promise.all([cookies(), headers()])
  const country = asCountry(c.get(COUNTRY_COOKIE)?.value) ?? countryFromIp(h.get('x-vercel-ip-country')) ?? 'MY'
  const fixed = h.get('x-lw-lang')
  const picked = fixed || c.get(LLANG_COOKIE)?.value
  const lang = picked ? asLLang(picked) : COUNTRY_LANG[country]
  const pre = (isLegereHost(h.get('host') || '') ? '' : '/legere') + (fixed ? `/${lang}` : '')
  return { lang, t: LTEXT[lang], pre, country }
}
