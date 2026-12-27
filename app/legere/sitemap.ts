import type { MetadataRoute } from 'next'
import { lwLiveProducts } from '@/lib/legere-db'
import { SITE } from './meta'

export const dynamic = 'force-dynamic'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages = ['', '/shop', '/ootd', '/studio', '/about', '/help', '/policies', '/terms']
  return [...pages, ...(await lwLiveProducts()).map(p => `/shop/${p.slug}`)].map(p => ({ url: SITE + p }))
}
