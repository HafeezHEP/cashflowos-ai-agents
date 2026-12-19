'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { deleteProduct, resendDownload, saveProduct, uploadSlot } from '@/app/_actions/shop'

export type EditProduct = {
  id: number
  title: string
  titleMs: string
  kind: string
  price: number
  oldPrice: number | null
  /** A running launch promo (set outside this form); shown as a note only. */
  promo?: { price: number; until: string } | null
  short: string
  shortMs: string
  body: string
  bodyMs: string
  bullets: string
  bulletsMs: string
  live: boolean
  featured: boolean
  coverUrl: string | null
  fileName: string | null
}

const BLANK = { title: '', titleMs: '', kind: 'ebook', price: '', oldPrice: '', short: '', shortMs: '', body: '', bodyMs: '', bullets: '', bulletsMs: '', live: false, featured: false }

/** Uploads straight to storage with a one-time link from the server. */
async function upload(kind: 'cover' | 'file', f: File): Promise<string> {
  const slot = await uploadSlot(kind, f.name, f.type, f.size)
  if (!slot.ok) throw new Error(slot.message)
  const body = new FormData()
  body.append('cacheControl', '3600')
  body.append('', f)
  const res = await fetch(slot.url, { method: 'PUT', body, headers: { 'x-upsert': 'false' } })
  if (!res.ok) throw new Error('Upload failed. Check your connection and try again.')
  return slot.path
}

export function ProductEditor({ product }: { product?: EditProduct }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [lang, setLang] = useState<'en' | 'ms'>('en')
  const [f, setF] = useState(() => product
    ? { ...product, price: String(product.price), oldPrice: product.oldPrice ? String(product.oldPrice) : '' }
    : BLANK)
  const [cover, setCover] = useState<File | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const set = (k: string, v: unknown) => setF(prev => ({ ...prev, [k]: v }))

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setMsg(null)
    try {
      let coverPath: string | undefined, filePath: string | undefined
      if (cover) { setBusy('Uploading cover…'); coverPath = await upload('cover', cover) }
      if (file) { setBusy(`Uploading ${file.name}…`); filePath = await upload('file', file) }
      setBusy('Saving…')
      const r = await saveProduct({
        id: product?.id, title: f.title, titleMs: f.titleMs, kind: f.kind,
        price: Number(f.price || 0), oldPrice: f.oldPrice ? Number(f.oldPrice) : null,
        short: f.short, shortMs: f.shortMs, body: f.body, bodyMs: f.bodyMs, bullets: f.bullets, bulletsMs: f.bulletsMs,
        live: f.live, featured: f.featured,
        coverPath, filePath, fileName: file?.name ?? null,
      })
      setMsg({ ok: r.ok, text: r.message })
      if (r.ok) {
        setOpen(false)
        if (!product) { setF(BLANK); setCover(null); setFile(null) }
        router.refresh()
      }
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Something went wrong.' })
    }
    setBusy('')
  }

  const remove = async () => {
    if (!product || !confirm(`Delete "${product.title}"? This cannot be undone.`)) return
    setBusy('Deleting…')
    const r = await deleteProduct(product.id)
    setBusy('')
    setMsg({ ok: r.ok, text: r.message })
    if (r.ok) { setOpen(false); router.refresh() }
  }

  const ms = lang === 'ms'
  return (
    <>
      {product
        ? <button type="button" className="linkbtn" onClick={() => setOpen(true)}>Edit</button>
        : <button type="button" className="btn" onClick={() => setOpen(true)}>+ Add product</button>}
      {open && (
        <div className="modal-backdrop" onClick={e => { if (e.target === e.currentTarget && !busy) setOpen(false) }}>
          <form className="modal os-modal" onSubmit={save}>
            <div className="modal-head">
              <h2>{product ? 'Edit product' : 'Add product'}</h2>
              <button type="button" className="modal-x" aria-label="Close" onClick={() => !busy && setOpen(false)}>✕</button>
            </div>
            {msg && <p className={`toast ${msg.ok ? 'ok' : 'bad'}`}>{msg.text}</p>}

            <div className="form-grid two">
              <label className="field"><span>Type</span>
                <select value={f.kind} onChange={e => set('kind', e.target.value)}>
                  <option value="ebook">E-book / guide</option>
                  <option value="template">Template</option>
                  <option value="tool">Tool</option>
                  <option value="bundle">Bundle</option>
                </select>
              </label>
              {product?.promo && (
                <p className="muted small">
                  Launch promo running: buyers pay RM{product.promo.price} until {product.promo.until} (Malaysia time), then the price below. It ends by itself.
                </p>
              )}
              <label className="field"><span>{product?.promo ? 'Normal price (RM) — after the promo' : 'Price (RM) — 0 for free'}</span>
                <input type="number" min="0" step="0.01" inputMode="decimal" value={f.price} onChange={e => set('price', e.target.value)} required />
              </label>
              <label className="field"><span>Was (RM) — optional, shows crossed out</span>
                <input type="number" min="0" step="0.01" inputMode="decimal" value={f.oldPrice} onChange={e => set('oldPrice', e.target.value)} />
              </label>
              <div className="field os-checks">
                <label><input type="checkbox" checked={f.live} onChange={e => set('live', e.target.checked)} /> On sale (shown in the shop)</label>
                <label><input type="checkbox" checked={f.featured} onChange={e => set('featured', e.target.checked)} /> Featured (shown first)</label>
              </div>
            </div>

            <div className="seg os-seg" role="tablist" aria-label="Language">
              <button type="button" aria-pressed={!ms} onClick={() => setLang('en')}>English</button>
              <button type="button" aria-pressed={ms} onClick={() => setLang('ms')}>Bahasa Melayu</button>
            </div>
            {ms && <p className="muted small">Leave any box empty to show the English text there.</p>}
            <label className="field"><span>Name{ms ? ' (BM)' : ''}</span>
              <input value={ms ? f.titleMs : f.title} onChange={e => set(ms ? 'titleMs' : 'title', e.target.value)} maxLength={120} required={!ms} placeholder={ms ? 'Panduan Bajet Keluarga' : 'Family Budget Guide'} />
            </label>
            <label className="field"><span>One-line summary{ms ? ' (BM)' : ''}</span>
              <input value={ms ? f.shortMs : f.short} onChange={e => set(ms ? 'shortMs' : 'short', e.target.value)} maxLength={240} />
            </label>
            <label className="field"><span>What&apos;s inside — one point per line{ms ? ' (BM)' : ''}</span>
              <textarea rows={4} value={ms ? f.bulletsMs : f.bullets} onChange={e => set(ms ? 'bulletsMs' : 'bullets', e.target.value)} maxLength={2000} />
            </label>
            <label className="field"><span>Full description{ms ? ' (BM)' : ''}</span>
              <textarea rows={5} value={ms ? f.bodyMs : f.body} onChange={e => set(ms ? 'bodyMs' : 'body', e.target.value)} maxLength={6000} />
            </label>

            <div className="form-grid two">
              <label className="field"><span>Cover image (JPG/PNG, up to 5 MB)</span>
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => setCover(e.target.files?.[0] ?? null)} />
                <small className="muted">{cover ? cover.name : product?.coverUrl ? 'Has a cover — choose a new one to replace it.' : 'No cover: the shop draws one in your brand colours.'}</small>
              </label>
              <label className="field"><span>Product file (PDF, ZIP, Excel…, up to 50 MB)</span>
                <input type="file" onChange={e => setFile(e.target.files?.[0] ?? null)} />
                <small className="muted">{file ? file.name : product?.fileName ? `Current: ${product.fileName}` : 'Needed before it can go on sale.'}</small>
              </label>
            </div>

            <div className="btnrow os-foot">
              <button className="btn" disabled={!!busy}>{busy || 'Save'}</button>
              <button type="button" className="btn ghost" disabled={!!busy} onClick={() => setOpen(false)}>Cancel</button>
              {product && <button type="button" className="btn danger os-del" disabled={!!busy} onClick={remove}>Delete</button>}
            </div>
          </form>
        </div>
      )}
    </>
  )
}

export function ResendButton({ refNo }: { refNo: string }) {
  const [state, setState] = useState<string>('')
  return (
    <button type="button" className="linkbtn" disabled={state === '…'} title={state || 'Email the download link again'}
      onClick={async () => {
        if (!confirm('Email this buyer their download link again?')) return
        setState('…')
        const r = await resendDownload(refNo)
        setState(r.ok ? 'Sent ✓' : r.message)
        if (!r.ok) alert(r.message)
      }}>
      {state === 'Sent ✓' ? 'Sent ✓' : 'Re-send link'}
    </button>
  )
}
