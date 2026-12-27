import type { Metadata } from 'next'
import type { LAll, LLang } from '@/lib/legere-text'
import { legereCtx } from './ctx'

export const SITE = 'https://www.legerewear.com'

/** A page's title, description and link preview (WhatsApp, Facebook), in the visitor's language. */
export async function pageMeta(pick: (t: LAll, lang: LLang) => { title: string; description: string; image?: string | null }): Promise<Metadata> {
  const { t, lang } = await legereCtx()
  const { title, description, image } = pick(t, lang)
  return {
    title, description,
    openGraph: { type: 'website', siteName: 'Légère Wear — House of REVA', title: `${title} · Légère Wear`, description, images: [{ url: image || '/legere/logo-full.png' }] },
  }
}
