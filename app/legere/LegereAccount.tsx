'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { LTEXT, type LLang } from '@/lib/legere-text'
import { readWish } from './LegerePlus'

const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const post = (body: unknown) => fetch('/api/legere/account', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

/** 0 = logged out, 1 = logged in, 2 = just logged in (the wishlist still needs merging). */
export function loginFlag(): number {
  if (typeof document === 'undefined') return 0
  return Number(document.cookie.match(/(?:^|;\s*)lw_in=(\d)/)?.[1] || 0)
}

const Person = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
    <circle cx="12" cy="8.2" r="3.7" fill="none" stroke="currentColor" strokeWidth="1.6" />
    <path d="M4.5 20.2c1.2-3.9 4.1-5.8 7.5-5.8s6.3 1.9 7.5 5.8" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
)
/** Header link to the account page. */
export function AccountNav({ href, lang }: { href: string; lang: LLang }) {
  const t = LTEXT[lang]
  return <Link href={href} className="lw-wishnav" aria-label={t.ac_nav} title={t.ac_nav}><Person /></Link>
}

/**
 * Keeps the wishlist the same on every device. Right after logging in, this device's saved pieces
 * join the account's; after that the account's list is the one that counts.
 */
export function WishSync() {
  useEffect(() => {
    const flag = loginFlag()
    if (!flag) return
    fetch('/api/legere/account', { cache: 'no-store' }).then(r => r.json()).then(j => {
      if (!j?.in) return
      const server: string[] = Array.isArray(j.wish) ? j.wish : []
      const next = flag === 2 ? [...new Set([...server, ...readWish()])] : server
      try { localStorage.setItem('lw_wish', JSON.stringify(next)) } catch { /* private mode */ }
      window.dispatchEvent(new Event('lw-wish'))
      if (flag === 2) {
        post({ action: 'wish', wish: next }).catch(() => undefined)
        document.cookie = `lw_in=1; Path=/; Max-Age=${60 * 86400}; SameSite=Lax`
      }
    }).catch(() => undefined)
  }, [])
  return null
}

/** Email box that sends the login link. */
export function LoginForm({ lang, expired }: { lang: LLang; expired: boolean }) {
  const t = LTEXT[lang]
  const [email, setEmail] = useState('')
  const [website, setWebsite] = useState('')
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle')
  const [err, setErr] = useState(expired ? t.ac_expired : '')
  const [devLink, setDevLink] = useState('')
  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!EMAIL_OK.test(email.trim())) return setErr(t.err_email)
    setErr(''); setState('busy')
    const res = await post({ action: 'login', email: email.trim(), lang, website }).catch(() => null)
    const j = await res?.json().catch(() => ({}))
    if (res?.ok) { setState('sent'); if (j?.devLink) setDevLink(j.devLink); return }
    setState('idle')
    setErr(res?.status === 429 ? t.ac_wait : j?.error === 'email' ? t.err_email : t.ac_err)
  }
  if (state === 'sent') return (
    <div className="lw-done" role="status">
      <div className="lw-done-t">{t.ac_sent}</div>
      {devLink && <p className="lw-small"><a href={devLink}>Local test: open the login link</a></p>}
    </div>
  )
  return (
    <form className="lw-card lw-form lw-ac-login" onSubmit={send} noValidate>
      <input className="lw-in" type="email" autoComplete="email" placeholder={t.ac_email_ph} aria-label={t.ac_email_ph} value={email} onChange={e => setEmail(e.target.value)} maxLength={200} />
      <input className="lw-hp" tabIndex={-1} autoComplete="off" aria-hidden="true" value={website} onChange={e => setWebsite(e.target.value)} />
      {err && <p className="lw-err" role="alert">{err}</p>}
      <button className="lw-btn" disabled={state === 'busy'}>{state === 'busy' ? t.ac_sending : t.ac_send}</button>
    </form>
  )
}

export function LogoutButton({ lang }: { lang: LLang }) {
  const t = LTEXT[lang]
  const router = useRouter()
  return (
    <button type="button" className="lw-link" onClick={async () => { await post({ action: 'logout' }).catch(() => null); router.refresh() }}>{t.ac_out}</button>
  )
}

type Addr = { line1: string; line2: string; city: string; state: string; postcode: string; country?: string }
/** Name, phone and address, filled in at checkout. */
export function DetailsForm({ lang, country, myStates, init }: { lang: LLang; country: string; myStates: string[]; init: { name: string; phone: string; address: Addr | null } }) {
  const t = LTEXT[lang]
  const a0 = init.address && init.address.country === country ? init.address : null
  const [f, setF] = useState({ name: init.name, phone: init.phone, line1: a0?.line1 || '', line2: a0?.line2 || '', city: a0?.city || '', state: a0?.state || '', postcode: a0?.postcode || '' })
  const [state, setState] = useState<'idle' | 'busy' | 'saved'>('idle')
  const [err, setErr] = useState('')
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => { setF({ ...f, [k]: e.target.value }); setState('idle') }
  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (f.phone && f.phone.replace(/\D/g, '').length < 8) return setErr(t.err_phone)
    setErr(''); setState('busy')
    const res = await post({ action: 'save', name: f.name, phone: f.phone, address: { line1: f.line1, line2: f.line2, city: f.city, state: f.state, postcode: f.postcode } }).catch(() => null)
    if (res?.ok) return setState('saved')
    setState('idle'); setErr(res?.status === 400 ? t.err_phone : t.ac_err)
  }
  return (
    <form className="lw-form" onSubmit={save} noValidate>
      <input className="lw-in" placeholder={t.f_name_req} autoComplete="name" value={f.name} onChange={set('name')} maxLength={100} />
      <input className="lw-in" placeholder={t.f_phone_req} type="tel" autoComplete="tel" value={f.phone} onChange={set('phone')} maxLength={20} />
      <input className="lw-in" placeholder={t.f_addr1} autoComplete="address-line1" value={f.line1} onChange={set('line1')} maxLength={160} />
      <input className="lw-in" placeholder={t.f_addr2} autoComplete="address-line2" value={f.line2} onChange={set('line2')} maxLength={160} />
      <div className="lw-row">
        <input className="lw-in" placeholder={t.f_city} autoComplete="address-level2" value={f.city} onChange={set('city')} maxLength={80} />
        <input className="lw-in" placeholder={t.f_post} autoComplete="postal-code" value={f.postcode} onChange={set('postcode')} maxLength={12} />
      </div>
      {country === 'MY' ? (
        <select className="lw-in" aria-label={t.f_state} value={f.state} onChange={set('state')}>
          <option value="">{t.f_state}</option>
          {myStates.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
      ) : country === 'ID' ? (
        <input className="lw-in" placeholder={t.f_state} autoComplete="address-level1" value={f.state} onChange={set('state')} maxLength={80} />
      ) : country === 'INTL' ? (
        <input className="lw-in" placeholder={t.f_country} autoComplete="country-name" value={f.state} onChange={set('state')} maxLength={80} />
      ) : null}
      {err && <p className="lw-err" role="alert">{err}</p>}
      <div className="lw-ac-save">
        <button className="lw-btn" disabled={state === 'busy'}>{state === 'busy' ? t.ac_saving : t.ac_save}</button>
        {state === 'saved' && <span className="lw-ok" role="status">✓ {t.ac_saved}</span>}
      </div>
    </form>
  )
}

/** How many pieces are saved on this device (kept in step with the account by WishSync). */
export function WishCount({ lang, href }: { lang: LLang; href: string }) {
  const t = LTEXT[lang]
  const [n, setN] = useState<number | null>(null)
  useEffect(() => {
    const sync = () => setN(readWish().length)
    sync(); window.addEventListener('lw-wish', sync)
    return () => window.removeEventListener('lw-wish', sync)
  }, [])
  return (
    <p>{n !== null && n > 0 && <b>{t.ac_wish_n.replace('{n}', String(n))} · </b>}<Link href={href} className="lw-link">{t.ac_wish_go} →</Link></p>
  )
}
