import 'server-only'
import { headers } from 'next/headers'
import { asLang, TEXT, type Lang, type Text } from '@/lib/shop-text'

/** Language (worked out in proxy.ts), link prefix ('' on shop.*, '/shop' elsewhere, plus '/ms' in BM) and the page's path without either. */
export async function shopCtx(): Promise<{ lang: Lang; t: Text; pre: string; path: string }> {
  const h = await headers()
  const lang = asLang(h.get('x-lw-lang'))
  const base = (h.get('host') || '').toLowerCase().startsWith('shop.') ? '' : '/shop'
  return { lang, t: TEXT[lang], pre: lang === 'ms' ? `${base}/ms` : base, path: h.get('x-hep-path') || '' }
}
