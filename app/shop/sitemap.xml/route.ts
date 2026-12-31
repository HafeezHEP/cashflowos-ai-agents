import { liveProducts } from '@/lib/shop'

// shop.highendpoint.com/sitemap.xml (proxy.ts serves shop.* from /shop/…): the page list for Google.
export const dynamic = 'force-dynamic'

const SITE = 'https://shop.highendpoint.com'

export async function GET() {
  const products = await liveProducts()
  // An empty list means the database could not be read; Google should try again, not drop every page.
  if (!products.length) return new Response('Try again later.', { status: 503 })
  // Slugs come from the dashboard, so only plain ones (the same rule as productBySlug) go into the XML.
  const paths = ['', '/products', '/policies', ...products.filter(p => /^[a-z0-9-]{1,80}$/.test(p.slug)).map(p => `/p/${p.slug}`)]
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${paths.flatMap(p => {
    // Each page twice, English and BM, each naming the other.
    const en = SITE + (p || '/'), ms = `${SITE}/ms${p}`
    const alt = `<xhtml:link rel="alternate" hreflang="en" href="${en}"/><xhtml:link rel="alternate" hreflang="ms" href="${ms}"/>`
    return [en, ms].map(u => `<url><loc>${u}</loc>${alt}</url>`)
  }).join('\n')}\n</urlset>\n`
  return new Response(xml, { headers: { 'content-type': 'application/xml; charset=utf-8' } })
}
