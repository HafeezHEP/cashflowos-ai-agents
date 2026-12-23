import { lwProducts } from '@/lib/legere-db'
import { PRE_LAUNCH, quoteCart, type CartLine } from '@/lib/legere'
import { countryOf } from '@/lib/legere-http'
import { checkLwCode } from '@/lib/legere-codes'

export const dynamic = 'force-dynamic'

// POST /api/legere/quote — price the bag (from the browser) for the visitor's country.
// Coming-soon pieces are priced too (a preview); checkout still refuses them.
export async function POST(req: Request) {
  if (PRE_LAUNCH) return Response.json({ ok: false, error: 'not_ready' }, { status: 403 })
  const b = await req.json().catch(() => ({}))
  const cart: CartLine[] = Array.isArray(b.cart) ? b.cart.slice(0, 20) : []
  // The waitlist code is checked against the email typed in the bag.
  const code = b.code ? await checkLwCode(b.code, String(b.email || '')) : null
  const q = quoteCart(cart, await lwProducts(), countryOf(req), !!b.myEast, true, { code: !!code?.ok })
  return Response.json({ ...q, codeState: code ? (code.ok ? 'ok' : code.why) : null })
}
