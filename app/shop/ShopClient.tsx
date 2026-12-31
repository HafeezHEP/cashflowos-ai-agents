'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { LANG_COOKIE, TEXT, type Lang } from '@/lib/shop-text'
import { fbqTrack } from './Pixel'

/** EN | BM switch: remembers the choice for a year and opens the same page at that language's address. */
export function LangSwitch({ lang }: { lang: Lang }) {
  const pick = (l: Lang) => {
    document.cookie = `${LANG_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`
    const [, shop = '', page] = /^(\/shop(?=\/|$))?(?:\/ms(?=\/|$))?(.*)$/.exec(location.pathname)!
    location.assign((`${shop}${l === 'ms' ? '/ms' : ''}${page}` || '/') + location.search)
  }
  return (
    <span className="s-lang" role="group" aria-label="Language">
      <button type="button" aria-pressed={lang === 'en'} onClick={() => pick('en')}>EN</button>
      <button type="button" aria-pressed={lang === 'ms'} onClick={() => pick('ms')}>BM</button>
    </span>
  )
}

/** Counts one visitor a day per browser (no personal data, no cookies). */
export function VisitBeacon() {
  useEffect(() => {
    try {
      const day = new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10)
      if (localStorage.getItem('hep_sv') === day) return
      localStorage.setItem('hep_sv', day)
      fetch('/api/shop/visit', { method: 'POST', keepalive: true }).catch(() => undefined)
    } catch { /* private mode: skip */ }
  }, [])
  return null
}

const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/
const PHONE_RE = /^[0-9+()\-.\s]{8,20}$/

/** The product page's buy box: name, email (+ phone only when ToyyibPay takes the payment) → payment page, or straight to the download for free items. */
export function BuyForm({ productId, lang, free, ready, needPhone = false, price = 0, name = '' }: { productId: number; lang: Lang; free: boolean; ready: boolean; needPhone?: boolean; price?: number; name?: string }) {
  const t = TEXT[lang]
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [f, setF] = useState({ name: '', email: '', phone: '', marketing: false })
  if (!ready) {
    return (
      <div className="s-buy">
        <button className="s-btn s-btn-gold s-btn-block" disabled>{t.coming_soon}</button>
        <p className="s-muted s-small">{t.coming_soon_note}</p>
      </div>
    )
  }
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!f.name.trim()) return setErr(t.err_name)
    if (!EMAIL_RE.test(f.email.trim())) return setErr(t.err_email)
    if (needPhone && !PHONE_RE.test(f.phone.trim())) return setErr(t.err_phone)
    setErr('')
    setBusy(true)
    try {
      const res = await fetch('/api/shop/checkout', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId, name: f.name.trim(), email: f.email.trim(), phone: f.phone.trim(), marketing: f.marketing, lang }),
      })
      const j = await res.json().catch(() => ({}))
      if (res.ok && typeof j.url === 'string') {
        fbqTrack('InitiateCheckout', { content_ids: [String(productId)], content_name: name, content_type: 'product', num_items: 1, value: price, currency: 'MYR' })
        window.location.href = j.url
        return
      }
      setErr(j.error || t.err_generic)
    } catch {
      setErr(t.err_generic)
    }
    setBusy(false)
  }
  return (
    <form className="s-buy" onSubmit={submit} noValidate>
      <div className="s-buy-h">{t.checkout_title}</div>
      <input className="s-in" placeholder={t.f_name} autoComplete="name" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} maxLength={100} />
      <input className="s-in" placeholder={t.f_email} type="email" autoComplete="email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} maxLength={200} />
      {needPhone && <input className="s-in" placeholder={t.f_phone} type="tel" autoComplete="tel" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} maxLength={20} />}
      <p className="s-muted s-small">{t.checkout_note}</p>
      <label className="s-consent">
        <input type="checkbox" checked={f.marketing} onChange={e => setF({ ...f, marketing: e.target.checked })} />
        <span>{t.consent}</span>
      </label>
      {err && <p className="s-err" role="alert">{err}</p>}
      <button className="s-btn s-btn-gold s-btn-block" disabled={busy}>{busy ? t.paying : free ? t.get_free : t.buy_now}</button>
      {/* needPhone = ToyyibPay takes the payment; this wording is about CHIP's QR page. */}
      {!free && !needPhone && (
        <div className="s-tng">
          <span className="s-tng-i" aria-hidden="true">📲</span>
          <div>
            <b>{t.tng_title}</b>
            <p>{t.tng_steps}</p>
            <p className="s-muted">{t.tng_note}</p>
          </div>
        </div>
      )}
      {!free && <p className="s-trust">🔒 {t.secure}</p>}
    </form>
  )
}

/** Phone only: price + buy button stuck to the bottom of the screen, hidden while the form itself is on screen. */
export function BuyBar({ price, label }: { price: string; label: string }) {
  const [hide, setHide] = useState(false)
  useEffect(() => {
    const form = document.getElementById('beli')
    if (!form) return
    const io = new IntersectionObserver(([e]) => setHide(e.isIntersecting))
    io.observe(form)
    return () => io.disconnect()
  }, [])
  return (
    <div className="s-buybar" hidden={hide}>
      <b>{price}</b>
      <a href="#beli" className="s-btn s-btn-gold">{label}</a>
    </div>
  )
}

/** "Free sample pages" box under the buy form: name + email → a lead, an email with the link, and the PDF opens. */
export function SampleForm({ productId, lang, name = '' }: { productId: number; lang: Lang; name?: string }) {
  const t = TEXT[lang]
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [err, setErr] = useState('')
  const [f, setF] = useState({ name: '', email: '', marketing: false, website: '' })
  if (!open) {
    return <button type="button" className="s-btn s-btn-line s-btn-block s-sample-btn" onClick={() => setOpen(true)}>📄 {t.sample_btn}</button>
  }
  if (done) return <p className="s-sample s-sample-done" role="status">✅ {t.sample_done}</p>
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!f.name.trim()) return setErr(t.err_name)
    if (!EMAIL_RE.test(f.email.trim())) return setErr(t.err_email)
    setErr('')
    setBusy(true)
    try {
      const res = await fetch('/api/shop/sample', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId, name: f.name.trim(), email: f.email.trim(), marketing: f.marketing, website: f.website, lang }),
      })
      const j = await res.json().catch(() => ({}))
      if (res.ok && typeof j.url === 'string') {
        fbqTrack('Lead', { content_ids: [String(productId)], content_name: name, content_category: 'free_sample' })
        setDone(true)
        window.location.href = j.url
        return
      }
      setErr(j.error || t.err_generic)
    } catch {
      setErr(t.err_generic)
    }
    setBusy(false)
  }
  return (
    <form className="s-buy s-sample" onSubmit={submit} noValidate>
      <div className="s-buy-h">{t.sample_title}</div>
      <p className="s-muted s-small">{t.sample_note}</p>
      <input className="s-in" placeholder={t.f_name} autoComplete="name" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} maxLength={100} />
      <input className="s-in" placeholder={t.f_email} type="email" autoComplete="email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} maxLength={200} />
      <input className="s-hp" tabIndex={-1} autoComplete="off" aria-hidden="true" value={f.website} onChange={e => setF({ ...f, website: e.target.value })} />
      <label className="s-consent">
        <input type="checkbox" checked={f.marketing} onChange={e => setF({ ...f, marketing: e.target.checked })} />
        <span>{t.consent}</span>
      </label>
      {err && <p className="s-err" role="alert">{err}</p>}
      <button className="s-btn s-btn-gold s-btn-block" disabled={busy}>{busy ? '…' : t.sample_get}</button>
    </form>
  )
}

/** Home page "Ask us anything" form → a lead in the dashboard's Pipeline. */
export function EnquiryForm({ lang }: { lang: Lang }) {
  const t = TEXT[lang]
  const [f, setF] = useState({ name: '', email: '', phone: '', message: '', website: '' })
  const [state, setState] = useState<'idle' | 'busy' | 'sent' | 'error'>('idle')
  const [err, setErr] = useState('')
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!f.name.trim()) return setErr(t.err_name)
    if (!EMAIL_RE.test(f.email.trim())) return setErr(t.err_email)
    setErr('')
    setState('busy')
    const res = await fetch('/api/shop/enquiry', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(f),
    }).catch(() => null)
    setState(res?.ok ? 'sent' : 'error')
  }
  if (state === 'sent') return <p className="s-ok" role="status">{t.f_sent}</p>
  return (
    <form className="s-ask" onSubmit={submit} noValidate>
      <div className="s-ask-row">
        <input className="s-in" placeholder={t.f_name} autoComplete="name" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} maxLength={100} />
        <input className="s-in" placeholder={t.f_email} type="email" autoComplete="email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} maxLength={200} />
      </div>
      <input className="s-in" placeholder={t.f_phone} type="tel" autoComplete="tel" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} maxLength={20} />
      <textarea className="s-in" placeholder={t.f_message} rows={4} value={f.message} onChange={e => setF({ ...f, message: e.target.value })} maxLength={2000} />
      {/* Bots fill every box; people never see this one. */}
      <input className="s-hp" tabIndex={-1} autoComplete="off" aria-hidden="true" value={f.website} onChange={e => setF({ ...f, website: e.target.value })} />
      {(err || state === 'error') && <p className="s-err" role="alert">{err || t.f_error}</p>}
      <button className="s-btn s-btn-gold" disabled={state === 'busy'}>{t.f_send}</button>
    </form>
  )
}

/** While a payment is being confirmed, look again every 4 seconds (for up to 2 minutes). */
export function AutoRefresh() {
  const router = useRouter()
  useEffect(() => {
    let n = 0
    const id = setInterval(() => {
      if (++n > 30) return clearInterval(id)
      router.refresh()
    }, 4000)
    return () => clearInterval(id)
  }, [router])
  return null
}
