'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { deleteLwProduct, lwPhotoSlot, saveLwProduct, sendLwLaunchEmails, setLwBooking, setLwOrder, setLwReview } from '@/app/_actions/legere'

// Buttons and forms on the dashboard's "Légère Wear" page.

type Msg = { ok: boolean; text: string } | null
const COLOUR_OPTS: [string, string, string][] = [['sage', 'Sage', '#8FA998'], ['peach', 'Peach', '#E8B4A0'], ['mocha', 'Mocha', '#6B4E3D'], ['gold', 'Gold Beige', '#C8A87C'], ['black', 'Black', '#1F1D1B'], ['off', 'Off white (cream)', '#E9E2D6'], ['steel', 'Steel & gold', '#B9B6B0']]
const KIND_OPTS: [string, string][] = [['set', 'Set (top + leggings)'], ['top', 'Top / bra'], ['bottom', 'Leggings / bottoms'], ['accessory', 'Accessory']]
const SHAPE_OPTS: [string, string][] = [['set', 'Set'], ['bra', 'Sports bra'], ['leggings', 'Leggings'], ['mat', 'Mat'], ['bottle', 'Bottle'], ['tote', 'Tote bag'], ['gift', 'Gift set']]

export type EditLw = {
  id: number
  name: { en: string; ms: string; id: string }
  desc: { en: string; ms: string; id: string }
  kind: string; shape: string; colours: string[]; sizes: string[]
  idr: number; myr: number; live: boolean; comingSoon: boolean; featured: boolean; sample: boolean
  image: string | null
  stock: { id: Record<string, number>; my: Record<string, number> }
  bundle?: boolean
}
const BLANK: Omit<EditLw, 'id'> = {
  name: { en: '', ms: '', id: '' }, desc: { en: '', ms: '', id: '' }, kind: 'set', shape: 'set', colours: ['sage'], sizes: ['XS', 'S', 'M', 'L', 'XL'],
  idr: 0, myr: 0, live: false, comingSoon: true, featured: false, sample: false, image: null, stock: { id: {}, my: {} },
}
const sk = (c: string, s: string) => `${c || '-'}|${s || '-'}`

export function LwProductEditor({ product }: { product?: EditLw }) {
  const router = useRouter()
  const start = product ?? { ...BLANK, id: 0 }
  const [open, setOpen] = useState(false)
  const [lang, setLang] = useState<'en' | 'ms' | 'id'>('en')
  const [f, setF] = useState({ ...start, sizesText: start.sizes.join(', '), myrText: start.myr ? String(start.myr) : '' })
  const [photo, setPhoto] = useState<File | null>(null)
  const [dropPhoto, setDropPhoto] = useState(false)
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState<Msg>(null)
  const sizes = f.sizesText.split(/[,\s]+/).map(s => s.trim().toUpperCase()).filter(Boolean)
  const rows = sizes.length ? sizes : ['']
  const setStock = (side: 'id' | 'my', k: string, v: string) => setF(p => ({ ...p, stock: { ...p.stock, [side]: { ...p.stock[side], [k]: Math.max(0, Math.floor(Number(v) || 0)) } } }))
  const toggleColour = (c: string) => setF(p => ({ ...p, colours: p.colours.includes(c) ? p.colours.filter(x => x !== c) : [...p.colours, c] }))

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setMsg(null)
    try {
      let imagePath: string | undefined = dropPhoto ? '' : undefined
      if (photo) {
        setBusy('Uploading photo…')
        const slot = await lwPhotoSlot(photo.type, photo.size)
        if (!slot.ok) throw new Error(slot.message)
        const body = new FormData(); body.append('cacheControl', '3600'); body.append('', photo)
        const up = await fetch(slot.url, { method: 'PUT', body, headers: { 'x-upsert': 'false' } })
        if (!up.ok) throw new Error('Upload failed. Check your connection and try again.')
        imagePath = slot.path
      }
      setBusy('Saving…')
      const r = await saveLwProduct({
        id: product?.id, name: f.name, desc: f.desc, kind: f.kind, shape: f.shape, colours: f.colours, sizes: f.sizesText,
        myr: Number(f.myrText), live: f.live, comingSoon: f.comingSoon, featured: f.featured, sample: f.sample, stock: f.stock, imagePath,
      })
      setMsg({ ok: r.ok, text: r.message })
      if (r.ok) { setOpen(false); router.refresh() }
    } catch (err) { setMsg({ ok: false, text: err instanceof Error ? err.message : 'Something went wrong.' }) }
    setBusy('')
  }
  const remove = async () => {
    if (!product || !confirm(`Remove “${product.name.en}” from the shop? This cannot be undone.`)) return
    setBusy('Removing…')
    const r = await deleteLwProduct(product.id)
    setBusy('')
    if (r.ok) { setOpen(false); router.refresh() } else setMsg({ ok: false, text: r.message })
  }

  return (
    <>
      {product
        ? <button type="button" className="linkbtn" onClick={() => setOpen(true)}>Edit</button>
        : <button type="button" className="btn" onClick={() => setOpen(true)}>+ Add product</button>}
      {open && (
        <div className="modal-backdrop" onClick={e => { if (e.target === e.currentTarget && !busy) setOpen(false) }}>
          <form className="modal lwa-modal" onSubmit={save}>
            <div className="modal-head">
              <h2>{product ? 'Edit product' : 'New product'}</h2>
              <button type="button" className="modal-x" aria-label="Close" onClick={() => !busy && setOpen(false)}>✕</button>
            </div>
            {msg && <p className={`toast ${msg.ok ? 'ok' : 'bad'}`}>{msg.text}</p>}

            <div className="seg os-seg" role="tablist" aria-label="Language">
              {(['en', 'ms', 'id'] as const).map(l => <button key={l} type="button" aria-pressed={lang === l} onClick={() => setLang(l)}>{{ en: 'English', ms: 'Bahasa Melayu', id: 'Bahasa Indonesia' }[l]}</button>)}
            </div>
            {lang !== 'en' && <p className="muted small">Leave empty to show the English text.</p>}
            <label className="field"><span>Name</span>
              <input value={f.name[lang]} maxLength={80} onChange={e => setF(p => ({ ...p, name: { ...p.name, [lang]: e.target.value } }))} /></label>
            <label className="field"><span>Description</span>
              <textarea rows={3} value={f.desc[lang]} maxLength={600} onChange={e => setF(p => ({ ...p, desc: { ...p.desc, [lang]: e.target.value } }))} /></label>

            <div className="form-grid two">
              <label className="field"><span>Type</span>
                <select value={f.kind} onChange={e => setF(p => ({ ...p, kind: e.target.value }))}>{KIND_OPTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
              <label className="field"><span>Drawing (used until you add a photo)</span>
                <select value={f.shape} onChange={e => setF(p => ({ ...p, shape: e.target.value }))}>{SHAPE_OPTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
              <label className="field"><span>Price in RM (all other countries follow it)</span>
                <input inputMode="decimal" value={f.myrText} onChange={e => setF(p => ({ ...p, myrText: e.target.value.replace(/[^\d.]/g, '') }))} placeholder="129" />
                <span className="muted small">The Rupiah price follows this at the live exchange rate.</span></label>
            </div>

            <div className="field"><span>Colours</span>
              <div className="lwa-colours">
                {COLOUR_OPTS.map(([k, l, hex]) => (
                  <label key={k} className="lwa-chip"><input type="checkbox" checked={f.colours.includes(k)} onChange={() => toggleColour(k)} /><i style={{ background: hex }} />{l}</label>
                ))}
              </div>
            </div>
            <label className="field"><span>Sizes — separated by commas; empty for one size</span>
              <input value={f.sizesText} onChange={e => setF(p => ({ ...p, sizesText: e.target.value }))} placeholder="XS, S, M, L, XL" /></label>

            {f.bundle ? <p className="muted small lwa-note">Stock: a gift set uses its items’ own stock. Change the numbers on those products instead.</p> : <div className="field"><span>Stock — how many you have in each warehouse</span>
              <div className="lwa-stockwrap">
                <table className="lwa-stock">
                  <thead><tr><th /><th colSpan={rows.length}>🇮🇩 Indonesia</th><th colSpan={rows.length}>🇲🇾 Malaysia</th></tr>
                    <tr><th /> {rows.map(s => <th key={'i' + s}>{s || 'qty'}</th>)}{rows.map(s => <th key={'m' + s}>{s || 'qty'}</th>)}</tr></thead>
                  <tbody>
                    {f.colours.map(c => (
                      <tr key={c}>
                        <th>{COLOUR_OPTS.find(o => o[0] === c)?.[1]}</th>
                        {(['id', 'my'] as const).flatMap(side => rows.map(s => (
                          <td key={side + s}><input aria-label={`${side} ${c} ${s}`} inputMode="numeric" value={f.stock[side][sk(c, s)] ?? ''} onChange={e => setStock(side, sk(c, s), e.target.value)} /></td>
                        )))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>}

            <div className="field"><span>Photo (JPG/PNG/WEBP, up to 5 MB)</span>
              {f.image && !dropPhoto && !photo && <div className="lwa-photo">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={f.image} alt="" /><button type="button" className="linkbtn" onClick={() => setDropPhoto(true)}>Remove photo</button></div>}
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => { setPhoto(e.target.files?.[0] ?? null); setDropPhoto(false) }} />
            </div>

            <div className="lwa-checks">
              <label><input type="checkbox" checked={f.live} onChange={e => setF(p => ({ ...p, live: e.target.checked }))} /> Show on the website</label>
              <label><input type="checkbox" checked={f.comingSoon} onChange={e => setF(p => ({ ...p, comingSoon: e.target.checked }))} /> Coming soon (shows “Notify me”, can’t be bought)</label>
              <label><input type="checkbox" checked={f.featured} onChange={e => setF(p => ({ ...p, featured: e.target.checked }))} /> Show on the home page</label>
              <label><input type="checkbox" checked={f.sample} onChange={e => setF(p => ({ ...p, sample: e.target.checked }))} /> Placeholder (shows “sample product” note on the website)</label>
            </div>

            <div className="btnrow os-foot">
              <button className="btn" disabled={!!busy}>{busy || 'Save'}</button>
              {product && <button type="button" className="btn ghost os-del" disabled={!!busy} onClick={remove}>Remove</button>}
            </div>
          </form>
        </div>
      )}
    </>
  )
}

export function LwOrderActions({ id, status, canEdit }: { id: number; status: string; canEdit: boolean }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [ship, setShip] = useState<null | { tracking: string; courier: string; url: string }>(null)
  const [msg, setMsg] = useState<Msg>(null)
  if (!canEdit) return null
  const go = async (s: string, extra?: { tracking: string; courier: string; url: string }) => {
    if (s === 'cancelled' && !confirm(status === 'pending' ? 'Cancel this unpaid order?' : 'Cancel this paid order? Its stock goes back on the shelf; refund the money yourself in Xendit.')) return
    setBusy(true); setMsg(null)
    const r = await setLwOrder(id, s, extra)
    setBusy(false); setMsg({ ok: r.ok, text: r.message })
    if (r.ok) { setShip(null); router.refresh() }
  }
  return (
    <div className="lwa-act">
      {status === 'paid' && <button className="btn sm" disabled={busy} onClick={() => go('packed')}>Packed</button>}
      {(status === 'paid' || status === 'packed') && <button className="btn sm" disabled={busy} onClick={() => setShip({ tracking: '', courier: '', url: '' })}>Shipped…</button>}
      {status === 'shipped' && <button className="btn sm ghost" disabled={busy} onClick={() => go('delivered')}>Delivered</button>}
      {['pending', 'paid', 'packed'].includes(status) && <button className="linkbtn" disabled={busy} onClick={() => go('cancelled')}>Cancel</button>}
      {ship && (
        <div className="modal-backdrop" onClick={e => { if (e.target === e.currentTarget && !busy) setShip(null) }}>
          <form className="modal" onSubmit={e => { e.preventDefault(); go('shipped', ship) }}>
            <div className="modal-head"><h2>Mark as shipped</h2><button type="button" className="modal-x" aria-label="Close" onClick={() => setShip(null)}>✕</button></div>
            <p className="muted">The buyer gets an email in their language with the tracking number.</p>
            <label className="field"><span>Tracking number</span><input autoFocus value={ship.tracking} maxLength={60} onChange={e => setShip({ ...ship, tracking: e.target.value })} /></label>
            <label className="field"><span>Courier (optional)</span><input value={ship.courier} maxLength={40} placeholder="J&T, Pos Laju, JNE, DHL…" onChange={e => setShip({ ...ship, courier: e.target.value })} /></label>
            <label className="field"><span>Tracking link (optional)</span><input value={ship.url} maxLength={300} placeholder="https://…" onChange={e => setShip({ ...ship, url: e.target.value })} /></label>
            {msg && !msg.ok && <p className="toast bad">{msg.text}</p>}
            <div className="btnrow"><button className="btn" disabled={busy || !ship.tracking.trim()}>{busy ? 'Saving…' : 'Save and email the buyer'}</button></div>
          </form>
        </div>
      )}
      {msg && !ship && <span className={`small ${msg.ok ? 'muted' : 'lwa-bad'}`}>{msg.text}</span>}
    </div>
  )
}

export function LwBookingActions({ id, status, attendance, canEdit }: { id: number; status: string; attendance?: string; canEdit: boolean }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<Msg>(null)
  if (!canEdit) return null
  const go = async (a: 'paid' | 'attended' | 'no_show' | 'cancelled') => {
    if (a === 'cancelled' && !confirm('Cancel this booking? The place becomes free again.')) return
    if (a === 'paid' && !confirm('Did this customer pay you (cash or transfer)? It will be added to Cash In.')) return
    setBusy(true); setMsg(null)
    const r = await setLwBooking(id, a)
    setBusy(false); setMsg({ ok: r.ok, text: r.message })
    if (r.ok) router.refresh()
  }
  return (
    <div className="lwa-act">
      {(status === 'requested' || status === 'pending') && <button className="btn sm" disabled={busy} onClick={() => go('paid')}>Mark paid</button>}
      {status === 'paid' && !attendance && <>
        <button className="btn sm ghost" disabled={busy} onClick={() => go('attended')}>Came</button>
        <button className="btn sm ghost" disabled={busy} onClick={() => go('no_show')}>Didn’t come</button>
      </>}
      {['requested', 'pending', 'paid'].includes(status) && <button className="linkbtn" disabled={busy} onClick={() => go('cancelled')}>Cancel</button>}
      {msg && !msg.ok && <span className="small lwa-bad">{msg.text}</span>}
    </div>
  )
}

/** Copies the waitlist's emails, ready to paste into an email "To" box. */
export function CopyEmails({ emails }: { emails: string[] }) {
  const [done, setDone] = useState(false)
  return <button type="button" className="btn ghost sm" onClick={async () => { await navigator.clipboard.writeText(emails.join(', ')); setDone(true); setTimeout(() => setDone(false), 2000) }}>{done ? '✓ Copied' : `Copy ${emails.length} emails`}</button>
}

/** Sends the launch email with each waitlist person's own 15% code (only once the shop is open). */
export function LwLaunchEmails({ waiting, open }: { waiting: number; open: boolean }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<Msg>(null)
  if (!open) return <span className="small muted">🎟️ Launch email with 15% codes: ready, sends once the shop is open</span>
  const go = async () => {
    if (!confirm(`Email the launch message with their own 15% code to ${waiting} waitlist ${waiting === 1 ? 'person' : 'people'}?`)) return
    setBusy(true); setMsg(null)
    const r = await sendLwLaunchEmails()
    setBusy(false); setMsg({ ok: r.ok, text: r.message }); router.refresh()
  }
  return (
    <span>
      {waiting > 0 && <button type="button" className="btn sm" disabled={busy} onClick={go}>{busy ? 'Sending…' : `🎟️ Send launch email + 15% codes (${waiting})`}</button>}
      {msg && <span className={`small ${msg.ok ? '' : 'lwa-bad'}`}> {msg.text}</span>}
    </span>
  )
}

/** Approve / hide / delete one review. */
export function LwReviewActions({ id, status, canEdit }: { id: number; status: string; canEdit: boolean }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<Msg>(null)
  if (!canEdit) return null
  const go = async (a: 'approved' | 'hidden' | 'delete') => {
    if (a === 'delete' && !confirm('Delete this review and its photos for good? This cannot be undone.')) return
    setBusy(true); setMsg(null)
    const r = await setLwReview(id, a)
    setBusy(false); setMsg({ ok: r.ok, text: r.message }); router.refresh()
  }
  return (
    <div className="btnrow">
      {status !== 'approved' && <button type="button" className="btn sm" disabled={busy} onClick={() => go('approved')}>✓ Approve</button>}
      {status !== 'hidden' && <button type="button" className="btn ghost sm" disabled={busy} onClick={() => go('hidden')}>Hide</button>}
      <button type="button" className="btn ghost sm" disabled={busy} onClick={() => go('delete')}>Delete</button>
      {msg && !msg.ok && <span className="small lwa-bad">{msg.text}</span>}
    </div>
  )
}
