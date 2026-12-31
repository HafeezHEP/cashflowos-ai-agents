'use client'
import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { COUNTRIES, LLANG_COOKIE, LLANGS, LTEXT, type Country as WCountry, type LLang } from '@/lib/legere-text'
import { CART_KEY, COLOURS, COUNTRY_COOKIE, COUNTRY_LIST, FLAG, OFFERS, SLOTS, fmtIDR, isAbroad, mixColour, PRE_LAUNCH, FEW_LEFT, needsState, stockKey, type CartLine, type Country, type OfferKey } from '@/lib/legere'
import { cameFrom, ShareFriend } from './LegerePlus'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const setCookie = (k: string, v: string) => { document.cookie = `${k}=${v}; path=/; max-age=31536000; samesite=lax` }

// ---- the bag, kept in this browser ----
export function readCart(): CartLine[] {
  try { const v = JSON.parse(localStorage.getItem(CART_KEY) || '[]'); return Array.isArray(v) ? v.slice(0, 20) : [] } catch { return [] }
}
export function writeCart(c: CartLine[]) {
  try { localStorage.setItem(CART_KEY, JSON.stringify(c.slice(0, 20))) } catch { /* private mode */ }
  window.dispatchEvent(new Event('lw-cart'))
}
function addToCart(line: CartLine) {
  const c = readCart()
  const same = c.find(x => x.id === line.id && x.colour === line.colour && x.size === line.size)
  if (same) same.qty = Math.min(10, same.qty + line.qty)
  else c.push(line)
  writeCart(c)
}

/** Header link to the bag with a little count. */
export function BagLink({ href, label }: { href: string; label: string }) {
  const [n, setN] = useState(0)
  useEffect(() => {
    const up = () => setN(readCart().reduce((s, l) => s + (Number(l.qty) || 0), 0))
    up()
    window.addEventListener('lw-cart', up)
    window.addEventListener('storage', up)
    return () => { window.removeEventListener('lw-cart', up); window.removeEventListener('storage', up) }
  }, [])
  return (
    <a href={href} className="lw-wishnav" aria-label={`${label} (${n})`} title={label}>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true"><path d="M5 8h14l1 13H4zM9 11V7a3 3 0 0 1 6 0v4" /></svg>
      {n > 0 && <span className="lw-wishnav-n">{n}</span>}
    </a>
  )
}

export function LangSwitch({ lang }: { lang: LLang }) {
  // A full load, so the header and footer change language too.
  const pick = (l: LLang) => {
    setCookie(LLANG_COOKIE, l)
    window.location.assign(window.location.pathname.replace(/^(\/legere)?(\/(en|ms|id)(?=\/|$))?\/?/, `$1/${l}/`).replace(/\/$/, '') + window.location.search)
  }
  return (
    <span className="lw-lang" role="group" aria-label="Language">
      {LLANGS.map(l => (
        <button key={l} type="button" aria-pressed={lang === l} onClick={() => pick(l)}>{l === 'ms' ? 'BM' : l.toUpperCase()}</button>
      ))}
    </span>
  )
}

/** Country = currency, shipping and which side of the partnership sells to you. */
export function CountrySwitch({ country, lang }: { country: Country; lang: LLang }) {
  const router = useRouter()
  const t = LTEXT[lang]
  return (
    <select className="lw-country" aria-label={t.country_label} value={country}
      onChange={e => { setCookie(COUNTRY_COOKIE, e.target.value); router.refresh() }}>
      {COUNTRY_LIST.map(c => <option key={c} value={c}>{FLAG[c]} {t.countries3[c]}</option>)}
    </select>
  )
}

/** The waitlist form → a lead in the dashboard (business: Store). */
export function WaitlistForm({ lang, country }: { lang: LLang; country?: Country }) {
  const t = LTEXT[lang]
  const [f, setF] = useState({ name: '', email: '', phone: '', country: (country || (lang === 'id' ? 'ID' : 'MY')) as WCountry, consent: false, website: '' })
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle')
  const [err, setErr] = useState('')
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!EMAIL_RE.test(f.email.trim())) return setErr(t.err_email)
    if (!f.consent) return setErr(t.err_consent)
    setErr('')
    setState('busy')
    const res = await fetch('/api/legere/waitlist', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...f, lang, from: cameFrom() }),
    }).catch(() => null)
    if (res?.ok) return setState('done')
    setErr(t.err_generic)
    setState('idle')
  }
  if (state === 'done') {
    return (
      <div className="lw-done" role="status">
        <div className="lw-done-t">{t.f_done_t}</div>
        <p>{t.f_done_d}</p>
        <ShareFriend lang={lang} />
      </div>
    )
  }
  return (
    <form className="lw-form" onSubmit={submit} noValidate>
      <div className="lw-row">
        <input className="lw-in" placeholder={t.f_name} autoComplete="name" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} maxLength={100} />
        <input className="lw-in" placeholder={t.f_email} type="email" autoComplete="email" required value={f.email} onChange={e => setF({ ...f, email: e.target.value })} maxLength={200} />
      </div>
      <div className="lw-row">
        <input className="lw-in" placeholder={t.f_phone} type="tel" autoComplete="tel" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} maxLength={20} />
        <select className="lw-in" aria-label={t.f_country} value={f.country} onChange={e => setF({ ...f, country: e.target.value as WCountry })}>
          {COUNTRIES.map(c => <option key={c} value={c}>{t.countries[c]}</option>)}
        </select>
      </div>
      <label className="lw-consent">
        <input type="checkbox" checked={f.consent} onChange={e => setF({ ...f, consent: e.target.checked })} />
        <span>{t.f_consent}</span>
      </label>
      {/* Bots fill every box; people never see this one. */}
      <input className="lw-hp" tabIndex={-1} autoComplete="off" aria-hidden="true" value={f.website} onChange={e => setF({ ...f, website: e.target.value })} />
      {err && <p className="lw-err" role="alert">{err}</p>}
      <button className="lw-btn" disabled={state === 'busy'}>{state === 'busy' ? t.f_busy : t.f_join}</button>
    </form>
  )
}

export type MixPiece = { id: number; name: string; colours: string[]; sizes: string[]; stock: Record<string, number> }

/** Mix-and-match set page: bra style, bra colour + size, leggings colour + size. One of each leaves the shelf. */
export function MixPicker({ lang, country, productId, tops, bottom, comingSoon, bagHref }: { lang: LLang; country: Country; productId: number; tops: MixPiece[]; bottom: MixPiece; comingSoon: boolean; bagHref: string }) {
  const t = LTEXT[lang]
  const [topId, setTopId] = useState(tops[0]?.id || 0)
  const top = tops.find(x => x.id === topId) || tops[0]
  const [tc, setTc] = useState(top?.colours[0] || '')
  const [bc, setBc] = useState(bottom.colours[0] || '')
  const [ts, setTs] = useState('')
  const [bs, setBs] = useState('')
  const [f, setF] = useState({ email: '', consent: false, website: '' })
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle')
  const [err, setErr] = useState('')
  const [added, setAdded] = useState(false)
  const left = (p: MixPiece, c: string, s: string) => Number(p.stock[stockKey(c, s)] ?? 0)
  const pickTop = (id: number) => { const n = tops.find(x => x.id === id); setTopId(id); if (n && !n.colours.includes(tc)) setTc(n.colours[0] || ''); setAdded(false) }
  const colour = top ? mixColour(top.id, tc, bc) : ''
  const size = ts && bs ? `${ts}+${bs}` : ''
  const out = !comingSoon && !!size && (left(top, tc, ts) <= 0 || left(bottom, bc, bs) <= 0)
  const add = () => {
    if (!size) return setErr(t.pick_sizes)
    setErr('')
    addToCart({ id: productId, colour, size, qty: 1 })
    setAdded(true)
  }
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!EMAIL_RE.test(f.email.trim())) return setErr(t.err_email)
    if (!f.consent) return setErr(t.err_consent)
    setErr('')
    setState('busy')
    const res = await fetch('/api/legere/waitlist', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: f.email, consent: f.consent, website: f.website, country, lang, productId, colour, size, from: cameFrom() }),
    }).catch(() => null)
    if (res?.ok) return setState('done')
    setErr(t.err_generic)
    setState('idle')
  }
  const swatches = (label: string, list: string[], v: string, set: (k: string) => void) => (
    <div className="lw-opt">
      <div className="lw-opt-l">{label}: <b>{COLOURS[v]?.name[lang]}</b></div>
      <div className="lw-swatches" role="radiogroup" aria-label={label}>
        {list.map(k => <button key={k} type="button" role="radio" aria-checked={v === k} aria-label={COLOURS[k]?.name[lang]} className="lw-sw" style={{ background: COLOURS[k]?.hex }} onClick={() => { set(k); setAdded(false) }} />)}
      </div>
    </div>
  )
  const sizes = (label: string, p: MixPiece, c: string, v: string, set: (k: string) => void) => (
    <div className="lw-opt">
      <div className="lw-opt-l">{label}</div>
      <div className="lw-sizes" role="radiogroup" aria-label={label}>
        {p.sizes.map(s => { const o = !comingSoon && left(p, c, s) <= 0; return <button key={s} type="button" role="radio" aria-checked={v === s} className="lw-size" disabled={o} title={o ? t.sold_out : undefined} onClick={() => { set(s); setAdded(false) }}>{s}</button> })}
      </div>
    </div>
  )
  if (!top) return null
  return (
    <div className="lw-picker">
      <div className="lw-opt">
        <div className="lw-opt-l">{t.mix_top}</div>
        <div className="lw-sizes" role="radiogroup" aria-label={t.mix_top}>
          {tops.map(x => <button key={x.id} type="button" role="radio" aria-checked={x.id === top.id} className="lw-size" style={{ width: 'auto', padding: '0 14px' }} onClick={() => pickTop(x.id)}>{x.name}</button>)}
        </div>
      </div>
      {swatches(t.mix_tc, top.colours, tc, setTc)}
      {sizes(t.mix_ts, top, tc, ts, setTs)}
      {swatches(t.mix_bc, bottom.colours, bc, setBc)}
      {sizes(t.mix_bs, bottom, bc, bs, setBs)}
      {comingSoon && !PRE_LAUNCH && (
        <div className="lw-addbag">
          <button type="button" className="lw-btn lw-btn-ghost lw-btn-block" onClick={add}>{t.add_to_bag}</button>
          {added && <p className="lw-ok" role="status">✓ {t.added} · <a href={bagHref} className="lw-link">{t.view_bag}</a></p>}
          <p className="lw-small lw-muted">{t.soon_bag}</p>
        </div>
      )}
      {!comingSoon ? (
        <div className="lw-addbag">
          {out ? <button className="lw-btn lw-btn-block" disabled>{t.sold_out}</button>
            : <button type="button" className="lw-btn lw-btn-block" onClick={add}>{t.add_to_bag}</button>}
          {err && <p className="lw-err" role="alert">{err}</p>}
          {added && <p className="lw-ok" role="status">✓ {t.added} · <a href={bagHref} className="lw-link">{t.view_bag}</a></p>}
        </div>
      ) : state === 'done' ? (
        <div className="lw-done lw-done-left" role="status"><div className="lw-done-t">{t.notify_done}</div><ShareFriend lang={lang} /></div>
      ) : (
        <form className="lw-notify" onSubmit={submit} noValidate>
          <div className="lw-notify-t">{t.notify_t}</div>
          <p>{t.notify_d}</p>
          <input className="lw-in" placeholder={t.f_email} type="email" autoComplete="email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} maxLength={200} />
          <label className="lw-consent">
            <input type="checkbox" checked={f.consent} onChange={e => setF({ ...f, consent: e.target.checked })} />
            <span>{t.f_consent}</span>
          </label>
          <input className="lw-hp" tabIndex={-1} autoComplete="off" aria-hidden="true" value={f.website} onChange={e => setF({ ...f, website: e.target.value })} />
          {err && <p className="lw-err" role="alert">{err}</p>}
          <button className="lw-btn lw-btn-block" disabled={state === 'busy'}>{state === 'busy' ? t.f_busy : t.notify_btn}</button>
        </form>
      )}
    </div>
  )
}

/** Product page: pick colour + size, then "Notify me" (coming soon) → waitlist with the interest. */
export function ProductPicker({ lang, country, productId, colours, sizes, comingSoon, stock, bagHref }: { lang: LLang; country: Country; productId: number; colours: string[]; sizes: string[]; comingSoon: boolean; stock: Record<string, number>; bagHref: string }) {
  const t = LTEXT[lang]
  const [colour, setColour] = useState(colours[0] || '')
  const [size, setSize] = useState(sizes.length ? '' : '-')
  const [f, setF] = useState({ email: '', consent: false, website: '' })
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle')
  const [err, setErr] = useState('')
  const [added, setAdded] = useState(false)
  const left = (c: string, s: string) => Number(stock[stockKey(c, s === '-' ? '' : s)] ?? 0)
  // Sold out in the chosen colour and size: offer "tell me when it's back" instead of the bag.
  const nowLeft = size ? left(colour, size) : -1
  const soldOut = !comingSoon && !!size && nowLeft <= 0
  const add = () => {
    if (!size) return setErr(t.pick_size)
    setErr('')
    addToCart({ id: productId, colour, size: size === '-' ? '' : size, qty: 1 })
    setAdded(true)
  }
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!EMAIL_RE.test(f.email.trim())) return setErr(t.err_email)
    if (!f.consent) return setErr(t.err_consent)
    setErr('')
    setState('busy')
    const res = await fetch('/api/legere/waitlist', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: f.email, consent: f.consent, website: f.website, country, lang, productId, colour, size: size === '-' ? '' : size, restock: soldOut, from: cameFrom() }),
    }).catch(() => null)
    if (res?.ok) return setState('done')
    setErr(t.err_generic)
    setState('idle')
  }
  return (
    <div className="lw-picker">
      {colours.length > 0 && (
        <div className="lw-opt">
          <div className="lw-opt-l">{t.colour}: <b>{COLOURS[colour]?.name[lang]}</b></div>
          <div className="lw-swatches" role="radiogroup" aria-label={t.colour}>
            {colours.map(k => (
              <button key={k} type="button" role="radio" aria-checked={colour === k} aria-label={COLOURS[k].name[lang]}
                className="lw-sw" style={{ background: COLOURS[k].hex }} onClick={() => setColour(k)} />
            ))}
          </div>
        </div>
      )}
      <div className="lw-opt">
        <div className="lw-opt-l">{t.size}{!sizes.length && <>: <b>{t.one_size}</b></>}</div>
        {sizes.length > 0 && (
          <div className="lw-sizes" role="radiogroup" aria-label={t.size}>
            {sizes.map(s => {
              const out = !comingSoon && left(colour, s) <= 0
              return <button key={s} type="button" role="radio" aria-checked={size === s} className={out ? 'lw-size lw-size-out' : 'lw-size'} title={out ? t.sold_out : undefined} onClick={() => { setSize(s); setAdded(false); setState('idle') }}>{s}</button>
            })}
          </div>
        )}
      </div>
      {comingSoon && !PRE_LAUNCH && (
        <div className="lw-addbag">
          <button type="button" className="lw-btn lw-btn-ghost lw-btn-block" onClick={add}>{t.add_to_bag}</button>
          {added && <p className="lw-ok" role="status">✓ {t.added} · <a href={bagHref} className="lw-link">{t.view_bag}</a></p>}
          <p className="lw-small lw-muted">{t.soon_bag}</p>
        </div>
      )}
      {!comingSoon && !soldOut ? (
        <div className="lw-addbag">
          {nowLeft > 0 && nowLeft <= FEW_LEFT && <p className="lw-few" role="status">{t.few_left.replace('{n}', String(nowLeft))}</p>}
          <button type="button" className="lw-btn lw-btn-block" onClick={add}>{t.add_to_bag}</button>
          {err && <p className="lw-err" role="alert">{err}</p>}
          {added && <p className="lw-ok" role="status">✓ {t.added} · <a href={bagHref} className="lw-link">{t.view_bag}</a></p>}
        </div>
      ) : state === 'done' ? (
        <div className="lw-done lw-done-left" role="status"><div className="lw-done-t">{soldOut ? t.back_done : t.notify_done}</div></div>
      ) : (
        <form className="lw-notify" onSubmit={submit} noValidate>
          <div className="lw-notify-t">{soldOut ? t.back_t : t.notify_t}</div>
          <p>{soldOut ? t.back_d : t.notify_d}</p>
          <input className="lw-in" placeholder={t.f_email} type="email" autoComplete="email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} maxLength={200} />
          <label className="lw-consent">
            <input type="checkbox" checked={f.consent} onChange={e => setF({ ...f, consent: e.target.checked })} />
            <span>{t.f_consent}</span>
          </label>
          <input className="lw-hp" tabIndex={-1} autoComplete="off" aria-hidden="true" value={f.website} onChange={e => setF({ ...f, website: e.target.value })} />
          {err && <p className="lw-err" role="alert">{err}</p>}
          <button className="lw-btn lw-btn-block" disabled={state === 'busy'}>{state === 'busy' ? t.f_busy : soldOut ? t.back_btn : t.notify_btn}</button>
        </form>
      )}
    </div>
  )
}

/** Studio booking: pick what, (day + time when it needs one), your details → a booking request. */
export function BookingForm({ lang, dates, taken, passed, payOnline }: { lang: LLang; dates: string[]; taken: Record<string, number>; passed: string[]; payOnline: boolean }) {
  const t = LTEXT[lang]
  const [offer, setOffer] = useState<OfferKey>('dropin')
  const o = OFFERS.find(x => x.key === offer)!
  const [date, setDate] = useState(dates[0] || '')
  const [slot, setSlot] = useState('')
  const [f, setF] = useState({ name: '', phone: '', email: '', note: '', website: '' })
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle')
  const [err, setErr] = useState('')
  const space = offer === 'ringan' ? 'ringan' : 'gerak'
  const left = (d: string, s: string) => o.capacity - (taken[`${d}|${s}|${space}`] || 0)
  const dayName = useMemo(() => new Intl.DateTimeFormat(lang === 'id' ? 'id-ID' : lang === 'ms' ? 'ms-MY' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }), [lang])
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!f.name.trim()) return setErr(t.err_name)
    if (f.phone.replace(/\D/g, '').length < 8) return setErr(t.err_wa)
    if (f.email.trim() && !EMAIL_RE.test(f.email.trim())) return setErr(t.err_email)
    if (o.needsSlot && (!date || !slot)) return setErr(t.err_slot)
    setErr('')
    setState('busy')
    const res = await fetch('/api/legere/book', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...f, offer, date: o.needsSlot ? date : '', slot: o.needsSlot ? slot : '', lang }),
    }).catch(() => null)
    if (res?.ok) {
      const j = await res.json().catch(() => ({}))
      if (typeof j.url === 'string') { window.location.href = j.url; return }
      return setState('done')
    }
    setErr(res?.status === 409 ? t.err_full : t.err_generic)
    setState('idle')
  }
  if (state === 'done') {
    return <div className="lw-done" role="status"><div className="lw-done-t">{t.book_done_t}</div><p>{t.book_done_d}</p></div>
  }
  return (
    <form className="lw-form" onSubmit={submit} noValidate>
      <div className="lw-opt-l">{t.pick_offer}</div>
      <div className="lw-offers" role="radiogroup" aria-label={t.pick_offer}>
        {OFFERS.map(x => (
          <button key={x.key} type="button" role="radio" aria-checked={offer === x.key} className="lw-offer-b" onClick={() => { setOffer(x.key); setSlot('') }}>
            <span>{t.offers[x.key].t}</span><b>{fmtIDR(x.idr)}</b>
          </button>
        ))}
      </div>
      {o.needsSlot && (
        <>
          <div className="lw-opt-l">{t.pick_date}</div>
          <div className="lw-dates">
            {dates.map(d => (
              <button key={d} type="button" aria-pressed={date === d} className="lw-date" onClick={() => { setDate(d); setSlot('') }}>
                {dayName.format(new Date(d + 'T00:00:00Z'))}
              </button>
            ))}
          </div>
          <div className="lw-opt-l">{t.pick_slot}</div>
          <div className="lw-slots">
            {SLOTS.map(s => {
              const n = left(date, s)
              const off = n <= 0 || passed.includes(`${date}|${s}`)
              return (
                <button key={s} type="button" disabled={off} aria-pressed={slot === s} className="lw-slot" onClick={() => setSlot(s)}>
                  {s}<small>{off ? t.full : `${n} ${t.left}`}</small>
                </button>
              )
            })}
          </div>
        </>
      )}
      <div className="lw-row">
        <input className="lw-in" placeholder={t.f_name_req} autoComplete="name" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} maxLength={100} />
        <input className="lw-in" placeholder={t.f_wa_req} type="tel" autoComplete="tel" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} maxLength={20} />
      </div>
      <input className="lw-in" placeholder={`${t.f_email} (${t.optional})`} type="email" autoComplete="email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} maxLength={200} />
      <textarea className="lw-in" rows={2} placeholder={t.f_note} value={f.note} onChange={e => setF({ ...f, note: e.target.value })} maxLength={500} />
      <input className="lw-hp" tabIndex={-1} autoComplete="off" aria-hidden="true" value={f.website} onChange={e => setF({ ...f, website: e.target.value })} />
      {err && <p className="lw-err" role="alert">{err}</p>}
      <button className="lw-btn" disabled={state === 'busy'}>{state === 'busy' ? t.book_busy : `${payOnline ? t.book_pay_btn : t.book_btn} · ${fmtIDR(o.idr)}`}</button>
    </form>
  )
}

/** The bag page: lines, totals for the visitor's country, then contact + address → Xendit. */
export function CartCheckout({ lang, country, myStates, testMode, ready, accountHref }: { lang: LLang; country: Country; myStates: string[]; testMode: boolean; ready: boolean; accountHref: string }) {
  const t = LTEXT[lang]
  const [cart, setCart] = useState<CartLine[] | null>(null)
  const [q, setQ] = useState<any>(null)
  const [f, setF] = useState({ name: '', email: '', phone: '', line1: '', line2: '', city: '', state: '', postcode: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [codeIn, setCodeIn] = useState('')
  const [code, setCode] = useState<{ code: string; email: string } | null>(null) // the code they pressed Apply on
  const [codeErr, setCodeErr] = useState('')
  const east = ['Sabah', 'Sarawak', 'Labuan'].includes(f.state)
  useEffect(() => { setCart(readCart()) }, [])
  // Logged in: fill in the saved details (only empty boxes, and the address only for the same country).
  const [acct, setAcct] = useState<string | null>(null)
  useEffect(() => {
    fetch('/api/legere/account', { cache: 'no-store' }).then(r => r.json()).then(j => {
      if (!j?.in) return
      setAcct(j.email)
      const a = j.address && j.address.country === country ? j.address : null
      setF(p => ({
        name: p.name || j.name || '', email: p.email || j.email || '', phone: p.phone || j.phone || '',
        line1: p.line1 || a?.line1 || '', line2: p.line2 || a?.line2 || '', city: p.city || a?.city || '', state: p.state || a?.state || '', postcode: p.postcode || a?.postcode || '',
      }))
    }).catch(() => undefined)
  }, [country])
  useEffect(() => {
    if (!cart) return
    fetch('/api/legere/quote', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cart, myEast: east, code: code?.code, email: code?.email }) })
      .then(r => r.json()).then(setQ).catch(() => setQ(null))
  }, [cart, east, code])
  const applyCode = () => {
    const c = codeIn.trim().toUpperCase()
    if (!c) return
    if (!EMAIL_RE.test(f.email.trim())) return setCodeErr(t.code_need_email)
    setCodeErr(''); setCode({ code: c, email: f.email.trim() })
  }
  const codeMsg = !code || !q ? '' : q.codeState === 'ok' ? '' : q.codeState === 'used' ? t.code_used : q.codeState === 'email' ? t.code_email : t.code_bad
  const fmt = (n: number) => (q?.currency === 'IDR' ? 'Rp ' + Math.round(n).toLocaleString('id-ID') : 'RM ' + (Number.isInteger(n) ? n : n.toFixed(2)))
  const setQty = (i: number, qty: number) => {
    const c = [...(cart || [])]
    if (qty <= 0) c.splice(i, 1); else c[i] = { ...c[i], qty: Math.min(10, qty) }
    writeCart(c); setCart(c)
  }
  const pay = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!f.name.trim()) return setErr(t.err_name)
    if (!EMAIL_RE.test(f.email.trim())) return setErr(t.err_email)
    if (f.phone.replace(/\D/g, '').length < 8) return setErr(t.err_phone)
    if (!f.line1.trim() || !f.city.trim() || !f.postcode.trim() || (needsState(country) && !f.state.trim())) return setErr(t.err_addr)
    setErr(''); setBusy(true)
    const res = await fetch('/api/legere/checkout', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cart, lang, name: f.name, email: f.email, phone: f.phone, code: q?.codeState === 'ok' ? code?.code : undefined, address: { line1: f.line1, line2: f.line2, city: f.city, state: f.state, postcode: f.postcode } }),
    }).catch(() => null)
    const j = await res?.json().catch(() => ({}))
    if (res?.ok && typeof j?.url === 'string') { window.location.href = j.url; return }
    setErr(j?.error === 'code' ? (j.why === 'used' ? t.code_used : j.why === 'email' ? t.code_email : t.code_bad) : j?.error === 'not_ready' ? t.ck_not_ready : j?.error === 'cart' ? t.ck_problem : j?.error === 'address' ? t.err_addr : t.err_generic)
    setBusy(false)
  }
  if (!cart) return null
  if (!cart.length) return <p className="lw-center lw-muted">{t.cart_empty}</p>
  const lineName = (l: CartLine) => {
    const ql = q?.lines?.find((x: any) => x.id === l.id && x.colour === l.colour && x.size === l.size)
    return ql
  }
  return (
    <div className="lw-checkout">
      <div>
        <div className="lw-cart">
          {cart.map((l, i) => {
            const ql = lineName(l)
            return (
              <div key={i} className={`lw-cline ${ql ? '' : 'is-bad'}`}>
                <span className="lw-cdot" style={{ background: COLOURS[l.colour]?.hex || COLOURS[l.colour.split('.')[1]?.split('+')[0]]?.hex || '#ddd' }} />
                <div className="lw-cline-n">
                  <b>{ql?.name || '—'}</b>
                  <small>{ql?.opt ? ql.opt[lang] : [COLOURS[l.colour]?.name[lang], l.size].filter(Boolean).join(' · ')}{!ql && ` · ${t.sold_out}`}</small>
                </div>
                <div className="lw-qty">
                  <button type="button" onClick={() => setQty(i, l.qty - 1)} aria-label="-">−</button>
                  <span>{l.qty}</span>
                  <button type="button" onClick={() => setQty(i, l.qty + 1)} aria-label="+">+</button>
                </div>
                <div className="lw-cline-p">{ql ? fmt(ql.total) : ''}</div>
              </div>
            )
          })}
        </div>
        {q && (
          <div className="lw-totals">
            <div><span>{t.subtotal}</span><span>{fmt(q.subtotal)}</span></div>
            {q.discount > 0 && <div className="lw-disc"><span>{q.discountKind === 'code' ? t.disc_code : t.disc_set}</span><span>− {fmt(q.discount)}</span></div>}
            <div><span>{t.ship_rates_t}</span><span>{q.shipping ? fmt(q.shipping) : t.free}</span></div>
            {q.freeTote && <div><span>{t.ck_tote}</span><span>{t.free}</span></div>}
            <div className="lw-total"><span>{t.total}</span><span>{fmt(q.total)}</span></div>
            {isAbroad(country) && <p className="lw-small lw-muted">{t.sg_note}</p>}
            {q.charge > 0 && <p className="lw-small"><b>{t.ck_charge} RM {q.charge.toFixed(2)}.</b> {t.ck_charge_note}</p>}
            <div className="lw-code">
              <label className="lw-opt-l" htmlFor="lw-code">{t.code_l}</label>
              {code && q?.codeState === 'ok' ? (
                <p className="lw-ok">✓ {code.code} · {q.discountKind === 'code' ? t.code_ok : t.disc_best} <button type="button" className="lw-link" onClick={() => { setCode(null); setCodeIn('') }}>{t.code_rm}</button></p>
              ) : (
                <div className="lw-row">
                  <input id="lw-code" className="lw-in" placeholder={t.code_ph} value={codeIn} onChange={e => { setCodeIn(e.target.value.toUpperCase()); setCodeErr('') }} maxLength={12} autoComplete="off" />
                  <button type="button" className="lw-btn lw-btn-ghost" onClick={applyCode}>{t.code_apply}</button>
                </div>
              )}
              {(codeErr || codeMsg) && <p className="lw-err" role="alert">{codeErr || codeMsg}</p>}
            </div>
            {q.problems?.length > 0 && <p className="lw-err">{t.ck_problem}</p>}
          </div>
        )}
      </div>
      <form className="lw-card lw-form" onSubmit={pay} noValidate>
        <p className="lw-offer">{t.checkout_t}</p>
        <p className="lw-ck-acct">{acct ? <>{t.ac_ck_in} <b>{acct}</b></> : <a className="lw-link" href={accountHref}>{t.ac_ck_hint} →</a>}</p>
        <div className="lw-opt-l">{t.ck_contact}</div>
        <input className="lw-in" placeholder={t.f_name_req} autoComplete="name" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} maxLength={100} />
        <div className="lw-row">
          <input className="lw-in" placeholder={t.f_email} type="email" autoComplete="email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} maxLength={200} />
          <input className="lw-in" placeholder={t.f_phone_req} type="tel" autoComplete="tel" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} maxLength={20} />
        </div>
        <div className="lw-opt-l">{t.ck_address} · {FLAG[country]} {t.countries3[country]}</div>
        <input className="lw-in" placeholder={t.f_addr1} autoComplete="address-line1" value={f.line1} onChange={e => setF({ ...f, line1: e.target.value })} maxLength={160} />
        <input className="lw-in" placeholder={t.f_addr2} autoComplete="address-line2" value={f.line2} onChange={e => setF({ ...f, line2: e.target.value })} maxLength={160} />
        <div className="lw-row">
          <input className="lw-in" placeholder={t.f_city} autoComplete="address-level2" value={f.city} onChange={e => setF({ ...f, city: e.target.value })} maxLength={80} />
          <input className="lw-in" placeholder={t.f_post} autoComplete="postal-code" value={f.postcode} onChange={e => setF({ ...f, postcode: e.target.value })} maxLength={12} />
        </div>
        {country === 'MY' ? (
          <select className="lw-in" aria-label={t.f_state} value={f.state} onChange={e => setF({ ...f, state: e.target.value })}>
            <option value="">{t.f_state}</option>
            {myStates.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        ) : country === 'ID' ? (
          <input className="lw-in" placeholder={t.f_state} autoComplete="address-level1" value={f.state} onChange={e => setF({ ...f, state: e.target.value })} maxLength={80} />
        ) : country === 'INTL' ? (
          <input className="lw-in" placeholder={t.f_country} autoComplete="country-name" value={f.state} onChange={e => setF({ ...f, state: e.target.value })} maxLength={80} />
        ) : null}
        <p className="lw-small lw-muted">{q?.charge ? t.ck_methods_card : country === 'ID' ? t.ck_methods_id : t.ck_methods_my}{testMode && <> · <b>{t.ck_test}</b></>}</p>
        {q?.soon ? <p className="lw-small lw-muted">{t.ck_soon}</p> : !ready && <p className="lw-small lw-muted">{t.ck_not_ready}</p>}
        {err && <p className="lw-err" role="alert">{err}</p>}
        <button className="lw-btn" disabled={busy || !q?.lines?.length || !ready || !!q?.soon}>{q?.soon ? t.ck_soon_btn : busy ? t.ck_paying : `${t.ck_pay}${q?.total ? ' · ' + fmt(q.total) : ''}`}</button>
        <p className="lw-trust">🔒 Xendit</p>
      </form>
    </div>
  )
}

/** While a payment is being confirmed, look again every 4 seconds (up to 2 minutes). */
export function AutoRefresh() {
  const router = useRouter()
  useEffect(() => {
    let n = 0
    const id = setInterval(() => { if (++n > 30) return clearInterval(id); router.refresh() }, 4000)
    return () => clearInterval(id)
  }, [router])
  return null
}

/** After a paid order, empty the bag. */
export function ClearCart() {
  useEffect(() => { writeCart([]) }, [])
  return null
}
