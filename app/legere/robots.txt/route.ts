import { SITE } from '../meta'

export const GET = () => new Response(`User-agent: *\nDisallow: /api/\n\nSitemap: ${SITE}/sitemap.xml\n`, { headers: { 'Content-Type': 'text/plain' } })
