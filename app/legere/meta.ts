import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { LLANGS, type LAll, type LLang } from '@/lib/legere-text'
import { legereCtx } from './ctx'

export const SITE = 'https://www.legerewear.com'

/** The same page in each language, for Google (hreflang). */
export const langUrls = (path: string) => ({ ...Object.fromEntries(LLANGS.map(l => [l, `${SITE}/${l}${path}`])), 'x-default': `${SITE}/en${path}` })

/** A page's title, description and link preview (WhatsApp, Facebook), in the visitor's language. */
export async function pageMeta(pick: (t: LAll, lang: LLang) => { title: string; description: string; image?: string | null }): Promise<Metadata> {
  const { t, lang } = await legereCtx()
  const { title, description, image } = pick(t, lang)
  const path = (await headers()).get('x-lw-path') || ''
  return {
    title, description,
    alternates: { canonical: `${SITE}/${lang}${path}`, languages: langUrls(path) },
    openGraph: { type: 'website', siteName: 'Légère Wear — House of REVA', title: `${title} · Légère Wear`, description, images: [{ url: image || '/legere/home/share.jpg' }] },
  }
}
