import { lwProducts } from '@/lib/legere-db'
import { PRE_LAUNCH, quoteCart, type CartLine } from '@/lib/legere'
import { countryOf } from '@/lib/legere-http'

export const dynamic = 'force-dynamic'

// POST /api/legere/quote — price the bag (from the browser) for the visitor's country.
// Coming-soon pieces are priced too (a preview); checkout still refuses them.
export async function POST(req: Request) {
  if (PRE_LAUNCH) return Response.json({ ok: false, error: 'not_ready' }, { status: 403 })
  const b = await req.json().catch(() => ({}))
  const cart: CartLine[] = Array.isArray(b.cart) ? b.cart.slice(0, 20) : []
  const q = quoteCart(cart, await lwProducts(), countryOf(req), !!b.myEast, true)
  return Response.json(q)
}
