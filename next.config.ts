import type { NextConfig } from 'next'
import { fileURLToPath } from 'node:url'
import { dirname } from 'node:path'

// Pin the workspace root to THIS folder. Without it, Next can pick a parent
// directory's lockfile as the root and print a confusing warning — beginners who
// clone this repo on its own never hit that, and this keeps it quiet regardless.
const here = dirname(fileURLToPath(import.meta.url))

const nextConfig: NextConfig = {
  turbopack: { root: here },
  images: {
    // Lets next/image shrink the shop covers, inside pages and the Légère lookbook pictures.
    remotePatterns: [new URL('https://kvmbcalpbqjxyztjkgbv.supabase.co/storage/v1/object/public/shop-covers/**')],
    // Keep each small copy 31 days: the free plan makes 5,000 a month. A changed picture needs a new file name.
    minimumCacheTTL: 2678400,
  },
}

export default nextConfig
