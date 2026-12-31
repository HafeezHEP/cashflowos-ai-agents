import type { MetadataRoute } from 'next'
import { lwLiveProducts } from '@/lib/legere-db'
import { langUrls, SITE } from './meta'
import { LLANGS } from '@/lib/legere-text'

export const dynamic = 'force-dynamic'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages = ['', '/shop', '/ootd', '/studio', '/about', '/help', '/policies', '/terms']
  return [...pages, ...(await lwLiveProducts()).map(p => `/shop/${p.slug}`)].flatMap(p => LLANGS.map(l => ({ url: `${SITE}/${l}${p}`, alternates: { languages: langUrls(p) } })))
}
