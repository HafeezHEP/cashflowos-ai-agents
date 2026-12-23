import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'
import { supabase, supabaseConfigured } from './supabase'
import { escHtml, isEmail, sendEmail } from './email'
import { asLLang, type LLang } from './legere-text'
import { COLOURS, PRE_LAUNCH } from './legere'
import { reviewLink } from './legere-reviews'

// Customer accounts, with no passwords: the buyer types their email, gets a login link
// (good for 30 minutes), and stays logged in on that device for 60 days.
// Each account is one 'lw_account' record (title = email; meta: name, phone, address, wish).
// Orders, reviews and the waitlist code are found by the same email.

const secret = () => process.env.ACCOUNT_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || 'dev'
const sign = (s: string) => createHmac('sha256', secret()).update(s).digest('base64url').slice(0, 32)
const b64 = (s: string) => Buffer.from(s).toString('base64url')
const unb64 = (s: string) => { try { return Buffer.from(s, 'base64url').toString() } catch { return '' } }
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))

export const ACCT_COOKIE = 'lw_acct'
export const ACCT_FLAG = 'lw_in' // readable by the page: 1 = logged in, 2 = just logged in (merge the wishlist once)
const LINK_MIN = 30
const SESSION_DAYS = 60

/** A signed "kind:email:until" token. */
function token(kind: 'link' | 'sess', email: string, minutes: number): string {
  const exp = Math.floor(Date.now() / 1000) + minutes * 60
  const body = `${b64(email)}.${exp}`
  return `${body}.${sign(`${kind}:${body}`)}`
}
function readToken(kind: 'link' | 'sess', t: unknown): string | null {
  if (typeof t !== 'string' || t.length > 400) return null
  const [e, exp, sig] = t.split('.')
  if (!e || !exp || !sig || !same(sig, sign(`${kind}:${e}.${exp}`))) return null
  if (Number(exp) < Date.now() / 1000) return null
  const email = unb64(e).toLowerCase()
  return isEmail(email) ? email : null
}
export const linkToken = (email: string) => token('link', email, LINK_MIN)
export const emailFromLink = (t: unknown) => readToken('link', t)
export const emailFromSession = (t: unknown) => readToken('sess', t)

export function sessionCookies(email: string, fresh: boolean): string[] {
  const sec = process.env.VERCEL ? '; Secure' : ''
  const age = SESSION_DAYS * 86400
  return [
    `${ACCT_COOKIE}=${token('sess', email, SESSION_DAYS * 1440)}; Path=/; Max-Age=${age}; HttpOnly; SameSite=Lax${sec}`,
    `${ACCT_FLAG}=${fresh ? 2 : 1}; Path=/; Max-Age=${age}; SameSite=Lax${sec}`,
  ]
}
export const logoutCookies = () => [`${ACCT_COOKIE}=; Path=/; Max-Age=0`, `${ACCT_FLAG}=; Path=/; Max-Age=0`]

/** The logged-in email on a server page, or null. */
export async function accountEmail(): Promise<string | null> {
  return emailFromSession((await cookies()).get(ACCT_COOKIE)?.value)
}

export type Address = { line1: string; line2: string; city: string; state: string; postcode: string; country: string }
export type Account = { id: number; email: string; name: string; phone: string; address: Address | null; wish: string[] }

const toAccount = (r: any): Account => ({
  id: r.id, email: String(r.meta?.email || r.title), name: String(r.meta?.name || ''), phone: String(r.meta?.phone || ''),
  address: r.meta?.address?.line1 ? r.meta.address : null,
  wish: Array.isArray(r.meta?.wish) ? r.meta.wish.filter((s: unknown) => typeof s === 'string').slice(0, 60) : [],
})

export async function getAccount(email: string): Promise<Account | null> {
  if (!supabaseConfigured || !isEmail(email)) return null
  const { data } = await supabase.from('records').select('id,title,meta').eq('category', 'lw_account').eq('meta->>email', email.toLowerCase()).order('id').limit(1)
  return data?.[0] ? toAccount(data[0]) : null
}

/** Find or make the account (first login makes it). */
export async function ensureAccount(email: string, lang: LLang): Promise<Account | null> {
  const have = await getAccount(email)
  if (have) {
    const { data } = await supabase.from('records').select('meta').eq('id', have.id).single()
    await supabase.from('records').update({ meta: { ...(data?.meta || {}), last_login: new Date().toISOString() } }).eq('id', have.id)
    return have
  }
  const { data, error } = await supabase.from('records').insert({
    category: 'lw_account', title: email, status: 'active', amount: 0,
    meta: { business: 'store', email, lang, wish: [], created: new Date().toISOString(), last_login: new Date().toISOString() },
  }).select('id,title,meta').single()
  return error || !data ? null : toAccount(data)
}

/** Change some of the account's fields (name, phone, address, wish). */
export async function updateAccount(email: string, patch: Partial<Omit<Account, 'id' | 'email'>>): Promise<boolean> {
  const a = await getAccount(email)
  if (!a) return false
  const { data } = await supabase.from('records').select('meta').eq('id', a.id).single()
  const { error } = await supabase.from('records').update({ meta: { ...(data?.meta || {}), ...patch, updated: new Date().toISOString() } }).eq('id', a.id)
  return !error
}

// ---- what the account page shows ----
export type AcOrder = {
  ref: string; status: string; created: string; total: number; currency: string
  lines: { name: string; opt: string; qty: number }[]; tracking: string; courier: string; trackUrl: string; reviewHref: string
}
export type AcReview = { productId: number; stars: number; text: string; status: string; created: string }

export async function accountData(email: string, lang: LLang): Promise<{ orders: AcOrder[]; reviews: AcReview[]; code: { code: string; used: boolean } | null; waitlist: boolean }> {
  const [o, rv, ld] = await Promise.all([
    supabase.from('records').select('status,amount,created_at,meta').eq('category', 'lw_order').eq('meta->>email', email)
      .in('status', ['paid', 'packed', 'shipped', 'delivered', 'cancelled']).order('created_at', { ascending: false }).limit(50),
    supabase.from('records').select('status,amount,created_at,meta').eq('category', 'lw_review').eq('meta->>email', email).order('created_at', { ascending: false }).limit(50),
    supabase.from('records').select('meta').eq('category', 'lead').eq('meta->>list', 'legere_waitlist').eq('meta->>email', email).limit(1),
  ])
  const orders: AcOrder[] = (o.data || []).map(r => {
    const m = r.meta || {}
    return {
      ref: String(m.ref), status: r.status, created: r.created_at, total: Number(r.amount), currency: String(m.currency || 'MYR'),
      lines: ((m.lines || []) as any[]).map(l => ({ name: String(l.name || ''), opt: String(l.opt?.[lang] || [COLOURS[l.colour]?.name[lang] || '', l.size || ''].filter(Boolean).join(' · ')), qty: Number(l.qty) || 1 })),
      tracking: String(m.tracking || ''), courier: String(m.courier || ''),
      trackUrl: typeof m.tracking_url === 'string' && m.tracking_url.startsWith('https://') ? m.tracking_url : '',
      reviewHref: r.status === 'delivered' || r.status === 'shipped' ? reviewLink(String(m.ref)).replace('https://www.legerewear.com', '') : '',
    }
  })
  const reviews: AcReview[] = (rv.data || []).map(r => ({ productId: Number(r.meta?.product_id), stars: Number(r.amount), text: String(r.meta?.text || ''), status: r.status, created: r.created_at }))
  const lead = ld.data?.[0]?.meta
  // The code is a launch-day surprise, so it shows only once the shop is open.
  const code = lead?.code && !PRE_LAUNCH ? { code: String(lead.code), used: !!lead.code_used } : null
  return { orders, reviews, code, waitlist: !!lead }
}

// ---- the login email ----
const TXT = {
  en: { subject: 'Your Légère Wear login link', hello: 'Hello,', body: 'Tap the button to log in to your Légère Wear account. The link works for 30 minutes.', btn: 'Log in', foot: "If you didn't ask for this, you can ignore this email. Nobody can log in without it." },
  ms: { subject: 'Pautan log masuk Légère Wear anda', hello: 'Hai,', body: 'Tekan butang untuk log masuk ke akaun Légère Wear anda. Pautan ini sah selama 30 minit.', btn: 'Log masuk', foot: 'Jika anda tidak memintanya, abaikan e-mel ini. Tiada sesiapa boleh log masuk tanpanya.' },
  id: { subject: 'Link masuk Légère Wear kamu', hello: 'Halo,', body: 'Ketuk tombol untuk masuk ke akun Légère Wear kamu. Link ini berlaku selama 30 menit.', btn: 'Masuk', foot: 'Kalau kamu tidak memintanya, abaikan email ini. Tidak ada yang bisa masuk tanpa link ini.' },
}
export async function sendLoginEmail(email: string, link: string, lang: LLang): Promise<boolean> {
  const t = TXT[asLLang(lang)]
  const html = `<div style="font-family:Georgia,serif;max-width:520px;margin:auto;color:#1A1A1A;background:#F5F1EB;padding:28px">
<div style="text-align:center;color:#C8A87C;letter-spacing:4px;font-size:20px">LÉGÈRE WEAR</div>
<div style="text-align:center;color:#8FA998;letter-spacing:2px;font-size:11px;margin-bottom:22px">House of REVA</div>
<p style="font-size:18px;color:#6B4E3D">${escHtml(t.hello)}</p>
<p style="font-family:Arial,sans-serif;font-size:14px;color:#5E5650;line-height:1.6">${escHtml(t.body)}</p>
<p style="text-align:center;margin:24px 0"><a href="${escHtml(link)}" style="display:inline-block;background:#8FA998;color:#fff;text-decoration:none;font-family:Arial,sans-serif;font-size:13px;letter-spacing:1px;padding:12px 26px;border-radius:999px">${escHtml(t.btn)}</a></p>
<p style="font-family:Arial,sans-serif;font-size:12px;color:#8A817A">${escHtml(t.foot)}</p>
<p style="font-style:italic;color:#5F7A68;text-align:center;margin-top:22px">Move. Breathe. Grow.</p></div>`
  const res = await sendEmail(email, t.subject, html, `${t.hello}\n${t.body}\n${link}\n\n${t.foot}`, { fromName: 'Légère Wear', replyTo: 'hello@legerewear.com' }).catch(() => null)
  return !!res?.ok
}
