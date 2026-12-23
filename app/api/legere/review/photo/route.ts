import { randomBytes } from 'node:crypto'
import { supabase, supabaseConfigured } from '@/lib/supabase'
import { COVERS_BUCKET, ipOf, limited } from '@/lib/shop'
import { reviewOrder } from '@/lib/legere-reviews'
import { clean } from '@/lib/legere-http'

export const dynamic = 'force-dynamic'

const TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }

// POST /api/legere/review/photo — a one-time upload address for a review photo (JPG/PNG/WEBP, 5 MB).
export async function POST(req: Request) {
  if (!supabaseConfigured) return Response.json({ ok: false }, { status: 503 })
  if (limited('lwrp:' + ipOf(req), 12)) return Response.json({ ok: false }, { status: 429 })
  const b = await req.json().catch(() => ({}))
  const ref = clean(b.ref, 20)
  if (!(await reviewOrder(ref, b.k))) return Response.json({ ok: false }, { status: 403 })
  const ext = TYPES[String(b.type)]
  if (!ext) return Response.json({ ok: false, error: 'type' }, { status: 400 })
  if (!(Number(b.size) > 0 && Number(b.size) <= 5 * 1024 * 1024)) return Response.json({ ok: false, error: 'size' }, { status: 400 })
  const path = `legere-reviews/${ref}/${Date.now()}-${randomBytes(6).toString('hex')}.${ext}`
  const { data, error } = await supabase.storage.from(COVERS_BUCKET).createSignedUploadUrl(path)
  if (error || !data?.signedUrl) return Response.json({ ok: false }, { status: 500 })
  return Response.json({ ok: true, url: data.signedUrl, path })
}
