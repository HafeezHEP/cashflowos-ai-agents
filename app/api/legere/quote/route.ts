import { lwProducts } from '@/lib/legere-db'
import { quoteCart, type CartLine } from '@/lib/legere'
import { countryOf } from '@/lib/legere-http'

export const dynamic = 'force-dynamic'

// POST /api/legere/quote — price the bag (from the browser) for the visitor's country.
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}))
  const cart: CartLine[] = Array.isArray(b.cart) ? b.cart.slice(0, 20) : []
  const q = quoteCart(cart, await lwProducts(), countryOf(req), !!b.myEast)
  return Response.json(q)
}
