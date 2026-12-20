import { callbackOk, type Side } from '@/lib/xendit'
import { isRefLW } from '@/lib/legere'
import { settleLw } from '@/lib/legere-orders'

export const dynamic = 'force-dynamic'

// POST /api/legere/xendit/id  or  /api/legere/xendit/my — Xendit's webhook for that account.
// Set this URL in each Xendit dashboard (Settings → Webhooks → Payment Session).
// The token header must match; then we ask Xendit itself for the session's real state.
export async function POST(req: Request, { params }: { params: Promise<{ side: string }> }) {
  const side = (await params).side
  if (side !== 'id' && side !== 'my') return new Response('not found', { status: 404 })
  if (!callbackOk(side as Side, req.headers.get('x-callback-token'))) return new Response('forbidden', { status: 403 })
  const b = await req.json().catch(() => ({}))
  const ref = b?.data?.reference_id
  if (isRefLW(ref)) await settleLw(ref)
  return Response.json({ ok: true })
}
