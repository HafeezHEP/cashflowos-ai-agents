'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { LTEXT, shareHref, type LLang } from '@/lib/legere-text'
import { asFrom, fromOf } from '@/lib/legere-visits'

/** Where this browser first came from, sent along with a waitlist sign-up. */
export const cameFrom = () => { try { return localStorage.getItem('lw_from') } catch { return null } }

/** After she joins the waitlist: pass it on by WhatsApp. */
export function ShareFriend({ lang }: { lang: LLang }) {
  return <a className="lw-btn lw-btn-ghost lw-share" href={shareHref(lang)} target="_blank" rel="noopener noreferrer">{LTEXT[lang].share_btn}</a>
}

/** Counts one visit per browser per day. */
export function VisitBeacon() {
  useEffect(() => {
    try {
      const from = fromOf(new URLSearchParams(location.search).get('utm_source'), document.referrer, navigator.userAgent, location.hostname)
      const before = asFrom(cameFrom())
      if (!before || (before === 'direct' && from !== 'direct')) localStorage.setItem('lw_from', from)
      const day = new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10)
      if (localStorage.getItem('lw_sv') === day) return
      localStorage.setItem('lw_sv', day)
      fetch('/api/legere/visit', { method: 'POST', body: from, keepalive: true }).catch(() => undefined)
    } catch { /* private mode: skip */ }
  }, [])
  return null
}

/** A thin bar at the very top that shows one short message at a time, changing every 5 seconds. */
export function AnnounceBar({ items, pre, label }: { items: { t: string; href: string }[]; pre: string; label: string }) {
  const [i, setI] = useState(0)
  useEffect(() => {
    if (items.length < 2) return
    const id = setInterval(() => setI(n => (n + 1) % items.length), 5000)
    return () => clearInterval(id)
  }, [items.length])
  const it = items[i]
  const href = it.href.startsWith('#') ? `${pre || '/'}${it.href}` : `${pre}${it.href}`
  return (
    <div className="lw-ann" role="region" aria-label={label} aria-live="polite">
      <Link key={i} href={href} className="lw-ann-t">{it.t}</Link>
    </div>
  )
}

/** The round WhatsApp button, bottom right. */
export function WhatsAppFab({ wa, label }: { wa: string; label: string }) {
  return (
    <a className="lw-wa" href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" aria-label={label} title={label}>
      <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
        <path fill="#fff" d="M16 3C9 3 3.3 8.7 3.3 15.7c0 2.5.7 4.8 2 6.8L3 29l6.7-2.2c1.9 1 4.1 1.6 6.3 1.6 7 0 12.7-5.7 12.7-12.7S23 3 16 3zm0 23.1c-2 0-4-.6-5.7-1.6l-.4-.2-4 1.3 1.3-3.9-.3-.4c-1.1-1.7-1.7-3.7-1.7-5.7C5.2 9.8 10 5 16 5s10.8 4.8 10.8 10.7S21.9 26.1 16 26.1zm5.9-8c-.3-.2-1.9-.9-2.2-1-.3-.1-.5-.2-.7.2-.2.3-.8 1-1 1.2-.2.2-.4.2-.7.1-.3-.2-1.4-.5-2.6-1.6-1-.9-1.6-1.9-1.8-2.3-.2-.3 0-.5.1-.7l.5-.6c.2-.2.2-.3.3-.6.1-.2 0-.4 0-.6l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4-.3.3-1.2 1.1-1.2 2.8 0 1.6 1.2 3.2 1.4 3.4.2.2 2.3 3.6 5.7 5 .8.3 1.4.5 1.9.7.8.3 1.5.2 2.1.1.6-.1 1.9-.8 2.2-1.5.3-.7.3-1.4.2-1.5-.1-.2-.3-.3-.6-.4z" />
      </svg>
    </a>
  )
}

/** The product picture from each side: tap it, or the buttons, to turn the piece around. */
export function TurnView({ views, name, lang }: { views: { k: 'all' | 'front' | 'side' | 'back'; src: string }[]; name: string; lang: LLang }) {
  const t = LTEXT[lang]
  const [i, setI] = useState(0)
  return (
    <div>
      <button type="button" className="lw-pd-img lw-turn" onClick={() => setI((i + 1) % views.length)} aria-label={`${name}, ${t.tv[views[i].k]}. ${t.tv_turn}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {views.map((v, n) => <img key={v.k} src={v.src} alt="" className={n === i ? 'is-on' : ''} />)}
        <span className="lw-turn-h" aria-hidden="true">↻ {t.tv_turn}</span>
      </button>
      <div className="lw-turn-b" role="group" aria-label={t.tv_turn}>
        {views.map((v, n) => <button type="button" key={v.k} aria-pressed={n === i} onClick={() => setI(n)}>{t.tv[v.k]}</button>)}
      </div>
      <p className="lw-turn-c lw-small lw-muted" aria-live="polite">{views[i].k === 'all' ? '\u00a0' : t.tv_sage}</p>
    </div>
  )
}

/* ---- Wishlist: saved on this device, and on the account when logged in ---- */
const WISH_KEY = 'lw_wish'
const WISH_EVT = 'lw-wish'
const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export function readWish(): string[] {
  try { const v = JSON.parse(localStorage.getItem(WISH_KEY) || '[]'); return Array.isArray(v) ? v.filter(x => typeof x === 'string').slice(0, 60) : [] } catch { return [] }
}
function writeWish(v: string[]) {
  try { localStorage.setItem(WISH_KEY, JSON.stringify(v)) } catch { /* private mode */ }
  window.dispatchEvent(new Event(WISH_EVT))
  // Logged in: keep the account's copy the same, so the list follows them to other devices.
  if (/(?:^|;\s*)lw_in=\d/.test(document.cookie)) fetch('/api/legere/account', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'wish', wish: v }) }).catch(() => undefined)
}
function useWish(): [string[], (slug: string) => void] {
  const [w, setW] = useState<string[]>([])
  useEffect(() => {
    const sync = () => setW(readWish())
    sync()
    window.addEventListener(WISH_EVT, sync)
    window.addEventListener('storage', sync)
    return () => { window.removeEventListener(WISH_EVT, sync); window.removeEventListener('storage', sync) }
  }, [])
  const toggle = (slug: string) => { const cur = readWish(); writeWish(cur.includes(slug) ? cur.filter(s => s !== slug) : [...cur, slug]) }
  return [w, toggle]
}

const Heart = ({ on }: { on: boolean }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
    <path d="M12 20.5s-7.5-4.6-9.3-9.2C1.5 8 3.6 4.5 7.1 4.5c2 0 3.4 1.1 4.9 2.9 1.5-1.8 2.9-2.9 4.9-2.9 3.5 0 5.6 3.5 4.4 6.8-1.8 4.6-9.3 9.2-9.3 9.2z"
      fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
  </svg>
)

/** The heart button: on a product card (corner) or on a product page (with words). */
export function WishHeart({ slug, lang, big }: { slug: string; lang: LLang; big?: boolean }) {
  const t = LTEXT[lang]
  const [w, toggle] = useWish()
  const on = w.includes(slug)
  return (
    <button type="button" className={big ? 'lw-wish lw-wish-big' : 'lw-wish'} aria-pressed={on} aria-label={on ? t.wish_rm : t.wish_add} title={on ? t.wish_rm : t.wish_add}
      onClick={e => { e.preventDefault(); e.stopPropagation(); toggle(slug) }}>
      <Heart on={on} />{big && <span>{on ? t.wish_nav : t.wish_add}</span>}
    </button>
  )
}

/** Header link to the wishlist, with how many pieces are saved. */
export function WishNav({ href, lang }: { href: string; lang: LLang }) {
  const [w] = useWish()
  const t = LTEXT[lang]
  return (
    <Link href={href} className="lw-wishnav" aria-label={`${t.wish_nav} (${w.length})`} title={t.wish_nav}>
      <Heart on={w.length > 0} />{w.length > 0 && <span className="lw-wishnav-n">{w.length}</span>}
    </Link>
  )
}

export type WishItem = { id: number; slug: string; href: string; name: string; img: string; dots: string[]; coming: boolean }

/** The wishlist page: the saved pieces, and one form to be told when they launch. */
export function WishList({ items, lang, country, shopHref }: { items: WishItem[]; lang: LLang; country: string; shopHref: string }) {
  const t = LTEXT[lang]
  const [w] = useWish()
  const [ready, setReady] = useState(false)
  useEffect(() => setReady(true), [])
  const saved = w.map(s => items.find(i => i.slug === s)).filter((x): x is WishItem => !!x)
  const [f, setF] = useState({ email: '', consent: false, website: '' })
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle')
  const [err, setErr] = useState('')
  if (!ready) return null
  if (!saved.length) return (
    <div className="lw-wish-empty">
      <p>{t.wish_empty}</p>
      <Link href={shopHref} className="lw-btn">{t.wish_browse}</Link>
    </div>
  )
  const coming = saved.filter(i => i.coming)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!EMAIL_OK.test(f.email.trim())) return setErr(t.err_email)
    if (!f.consent) return setErr(t.err_consent)
    setErr(''); setState('busy')
    const res = await fetch('/api/legere/waitlist', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: f.email, consent: f.consent, website: f.website, country, lang, productIds: coming.map(i => i.id), from: cameFrom() }),
    }).catch(() => null)
    if (res?.ok) return setState('done')
    setErr(t.err_generic); setState('idle')
  }
  return (
    <>
      <div className="lw-pgrid">
        {saved.map(i => (
          <div key={i.slug} className="lw-pcard-w">
            <Link href={i.href} className="lw-pcard">
              <div className="lw-pcard-img">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {i.img && <img src={i.img} alt={i.name} />}
                {i.coming && <span className="lw-badge">{t.coming}</span>}
              </div>
              <div className="lw-pcard-b">
                <div className="lw-pcard-n">{i.name}</div>
                {i.dots.length > 1 && <span className="lw-dots" aria-hidden="true">{i.dots.map(h => <i key={h} style={{ background: h }} />)}</span>}
              </div>
            </Link>
            <WishHeart slug={i.slug} lang={lang} />
          </div>
        ))}
      </div>
      {coming.length > 0 && (state === 'done'
        ? <div className="lw-done lw-wish-form" role="status"><div className="lw-done-t">{t.wish_n_done}</div><ShareFriend lang={lang} /></div>
        : (
          <form className="lw-notify lw-wish-form" onSubmit={submit} noValidate>
            <div className="lw-notify-t">{t.wish_n_t}</div>
            <p>{t.wish_n_d}</p>
            <input className="lw-in" placeholder={t.f_email} type="email" autoComplete="email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} maxLength={200} />
            <label className="lw-consent">
              <input type="checkbox" checked={f.consent} onChange={e => setF({ ...f, consent: e.target.checked })} />
              <span>{t.f_consent}</span>
            </label>
            <input className="lw-hp" tabIndex={-1} autoComplete="off" aria-hidden="true" value={f.website} onChange={e => setF({ ...f, website: e.target.value })} />
            {err && <p className="lw-err" role="alert">{err}</p>}
            <button className="lw-btn lw-btn-block" disabled={state === 'busy'}>{state === 'busy' ? t.f_busy : t.notify_btn}</button>
          </form>
        ))}
    </>
  )
}

/* ---- Reviews ---- */
export function Stars({ n, size = 14 }: { n: number; size?: number }) {
  return (
    <span className="lw-stars" style={{ fontSize: size }} aria-label={`${n} / 5`}>
      {[1, 2, 3, 4, 5].map(i => <i key={i} className={n >= i - 0.25 ? 'on' : n >= i - 0.75 ? 'half' : ''}>★</i>)}
    </span>
  )
}

export type ReviewItem = { id: number; name: string; img: string; done: boolean }

/** One card per piece in the order: stars, words, name, up to 2 photos. */
export function ReviewForm({ items, lang, orderRef, k, firstName }: { items: ReviewItem[]; lang: LLang; orderRef: string; k: string; firstName: string }) {
  return <div className="lw-rvf">{items.map(i => <ReviewOne key={i.id} item={i} lang={lang} orderRef={orderRef} k={k} firstName={firstName} />)}</div>
}

function ReviewOne({ item, lang, orderRef, k, firstName }: { item: ReviewItem; lang: LLang; orderRef: string; k: string; firstName: string }) {
  const t = LTEXT[lang]
  const [stars, setStars] = useState(0)
  const [text, setText] = useState('')
  const [name, setName] = useState(firstName)
  const [files, setFiles] = useState<File[]>([])
  const [state, setState] = useState<'idle' | 'busy' | 'done'>(item.done ? 'done' : 'idle')
  const [err, setErr] = useState('')
  const pick = (list: FileList | null) => {
    const ok = [...(list || [])].filter(f => /^image\/(jpeg|png|webp)$/.test(f.type) && f.size <= 5 * 1024 * 1024)
    if ((list?.length || 0) > ok.length) setErr(t.rv_photo_bad); else setErr('')
    setFiles([...files, ...ok].slice(0, 2))
  }
  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!stars) return setErr(t.rv_need_stars)
    setErr(''); setState('busy')
    try {
      const photos: string[] = []
      for (const f of files) {
        const s = await fetch('/api/legere/review/photo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ref: orderRef, k, type: f.type, size: f.size }) }).then(r => r.json())
        if (!s?.ok) throw new Error('slot')
        const body = new FormData(); body.append('cacheControl', '3600'); body.append('', f)
        const up = await fetch(s.url, { method: 'PUT', body, headers: { 'x-upsert': 'false' } })
        if (!up.ok) throw new Error('upload')
        photos.push(s.path)
      }
      const res = await fetch('/api/legere/review', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ref: orderRef, k, productId: item.id, stars, text, name, photos }) })
      if (res.ok || res.status === 409) return setState('done')
      throw new Error('save')
    } catch { setErr(t.err_generic); setState('idle') }
  }
  return (
    <div className="lw-card lw-rv-card">
      <div className="lw-rv-head">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {item.img && <img src={item.img} alt="" />}
        <b>{item.name}</b>
      </div>
      {state === 'done' ? <p className="lw-ok">✓ {t.rv_done}</p> : (
        <form onSubmit={send} noValidate className="lw-form">
          <div className="lw-rv-pick" role="radiogroup" aria-label={t.rv_stars}>
            {[1, 2, 3, 4, 5].map(i => <button key={i} type="button" role="radio" aria-checked={stars === i} aria-label={`${i}`} className={stars >= i ? 'on' : ''} onClick={() => setStars(i)}>★</button>)}
          </div>
          <textarea className="lw-in" rows={4} placeholder={t.rv_text_ph} value={text} onChange={e => setText(e.target.value)} maxLength={1200} />
          <input className="lw-in" placeholder={t.rv_name_ph} value={name} onChange={e => setName(e.target.value)} maxLength={40} />
          <label className="lw-rv-photo">
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={e => { pick(e.target.files); e.target.value = '' }} disabled={files.length >= 2} />
            <span>📷 {t.rv_photo} ({files.length}/2)</span>
          </label>
          {files.length > 0 && <div className="lw-rv-thumbs">{files.map((f, i) => (
            <span key={i}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={URL.createObjectURL(f)} alt="" />
              <button type="button" aria-label="×" onClick={() => setFiles(files.filter((_, j) => j !== i))}>×</button>
            </span>))}</div>}
          {err && <p className="lw-err" role="alert">{err}</p>}
          <button className="lw-btn lw-btn-block" disabled={state === 'busy'}>{state === 'busy' ? t.f_busy : t.rv_send}</button>
          <p className="lw-small lw-muted">{t.rv_note}</p>
        </form>
      )}
    </div>
  )
}
