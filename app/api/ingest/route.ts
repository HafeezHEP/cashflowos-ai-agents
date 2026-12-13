import { revalidatePath } from 'next/cache'
import { supabase, supabaseConfigured } from '@/lib/supabase'
import { sendMessage } from '@/lib/telegram'
import { MAX_BODY_BYTES, bearerKey, handleIngest, parseIngestBody, type IngestResult } from '@/lib/websites'

// POST /api/ingest — the ONE door the owner's websites use to send in sales,
// enquiries (leads) and daily visitor counts. See docs/website-feed.md.
//
// No login cookie here (proxy.ts lets /api/ingest through): every request must
// carry `Authorization: Bearer <site key>`, checked in lib/websites.ts against the
// sha256 hashes stored on the website row. Keys are never logged. Each site has two:
//   • the secret SERVER key (hep_live_…): sales, leads and visitors
//   • the public FORM key (hep_form_…): leads only, safe to put in a web page
//
// CORS is open (any origin may POST) so a web page can send LEADS with the form key.

export const dynamic = 'force-dynamic'

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Max-Age': '86400',
}

const reply = (r: IngestResult) =>
  Response.json(r.body, { status: r.status, headers: { ...CORS, 'Cache-Control': 'no-store' } })

/** CORS preflight from a browser. */
export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS })
}

export async function POST(req: Request) {
  if (!supabaseConfigured) return reply({ status: 503, body: { ok: false, error: 'The dashboard database is not connected yet.' } })

  // Refuse big bodies before reading them (and again after, for chunked uploads).
  const declared = Number(req.headers.get('content-length') || 0)
  if (declared > MAX_BODY_BYTES) return reply({ status: 413, body: { ok: false, error: 'Body is too large (max 10 KB).' } })
  const text = await req.text().catch(() => '')
  const parsed = parseIngestBody(text)
  if (!parsed.ok) return reply(parsed.result)

  const owner = process.env.OWNER_CHAT_ID?.trim()
  const result = await handleIngest(bearerKey(req.headers.get('authorization')), parsed.body, {
    db: supabase,
    notify: owner ? (html: string) => sendMessage(owner, html) : undefined,
  }, {
    fromBrowser: !!req.headers.get('origin'),
    // Vercel puts the real caller first in x-forwarded-for.
    ip: (req.headers.get('x-forwarded-for') || '').split(',')[0].trim().slice(0, 64) || req.headers.get('x-real-ip'),
  })

  if (result.body.ok && !result.body.duplicate) {
    revalidatePath('/websites')
    revalidatePath('/cash-in')
    revalidatePath('/leads')
    revalidatePath('/')
  }
  return reply(result)
}
