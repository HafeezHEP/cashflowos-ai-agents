import 'server-only'
import { createHash, timingSafeEqual } from 'crypto'
import { supabase, supabaseConfigured } from './supabase'

// Who may call a cron URL. Same rules as app/api/cron-daily/route.ts (copied, not shared,
// so that file stays untouched):
//   • "Authorization: Bearer <CRON_SECRET>" when CRON_SECRET is set (16+ characters), or
//   • "Authorization: Bearer <token>" where the token is the 'brief_trigger' value kept in
//     the private app_secrets table (32+ characters) — this is what Supabase pg_cron sends.
// FAILS CLOSED: with neither configured, nobody gets in.

// Constant-time compare (hash first so lengths never leak).
const same = (a: string, b: string) =>
  timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest())

export async function cronAuthorized(req: Request): Promise<boolean> {
  const secret = process.env.CRON_SECRET?.trim()
  const auth = req.headers.get('authorization') || ''
  if (!!secret && secret.length >= 16 && same(auth, `Bearer ${secret}`)) return true
  if (supabaseConfigured && auth.startsWith('Bearer ') && auth.length > 40) {
    const { data } = await supabase.from('app_secrets').select('value').eq('name', 'brief_trigger').maybeSingle<{ value: string }>()
    return !!data?.value && data.value.length >= 32 && same(auth, `Bearer ${data.value}`)
  }
  return false
}
