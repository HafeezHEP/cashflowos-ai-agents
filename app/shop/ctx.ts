import 'server-only'
import { cookies, headers } from 'next/headers'
import { asLang, LANG_COOKIE, TEXT, type Lang, type Text } from '@/lib/shop-text'

/** Language (the visitor's pick, else their browser's) and link prefix for shop pages: '' on shop.*, '/shop' elsewhere. */
export async function shopCtx(): Promise<{ lang: Lang; t: Text; pre: string }> {
  const [c, h] = await Promise.all([cookies(), headers()])
  const lang = asLang(c.get(LANG_COOKIE)?.value ?? (h.get('accept-language') || '').slice(0, 2).toLowerCase())
  const pre = (h.get('host') || '').toLowerCase().startsWith('shop.') ? '' : '/shop'
  return { lang, t: TEXT[lang], pre }
}
