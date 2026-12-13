'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Icon from '@/app/_components/Icon'
import Modal from '@/app/_components/Modal'
import { useBusiness } from '@/app/_components/BusinessSwitch'
import type { FieldDef } from '@/lib/record-fields'
import { RECEIPT_MAX_BYTES, RECEIPT_TYPES } from '@/lib/hr'
import { receiptUploadUrl } from '@/app/_actions/hr'

type Result = { ok: boolean; message: string }

// The HR pages' own Add / Edit form: a button that opens a modal with the given
// fields and sends the values to a server action (which checks everything again).
// With `receipt`, it also takes a photo/PDF and uploads it straight to private
// storage first (a one-time signed link from the server), then saves its path.
export default function HrForm({
  label, title, fields, initial, action, receipt, trigger = 'button', kind = 'primary', submitLabel = 'Save', note, showResult,
}: {
  label: string
  title: string
  fields: FieldDef[]
  initial?: Record<string, string>
  action: (values: Record<string, string>) => Promise<Result>
  receipt?: boolean
  trigger?: 'button' | 'edit' | 'big'
  kind?: 'primary' | 'ghost'
  submitLabel?: string
  note?: string
  showResult?: boolean
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      {trigger === 'edit' ? (
        <button type="button" className="iconbtn" onClick={() => setOpen(true)} title={label} aria-label={label}>
          <Icon name="edit" size={15} />
        </button>
      ) : (
        <button type="button" className={`btn${trigger === 'big' ? ' hr-big-btn' : ' sm'}${kind === 'ghost' ? ' ghost' : ''}`} onClick={() => setOpen(true)}>
          <Icon name="plus" size={14} /> {label}
        </button>
      )}
      {open ? (
        <FormBody title={title} fields={fields} initial={initial} action={action} receipt={receipt} submitLabel={submitLabel} note={note} showResult={showResult} onClose={() => setOpen(false)} />
      ) : null}
    </>
  )
}

function FormBody({
  title, fields, initial, action, receipt, submitLabel, note, showResult, onClose,
}: {
  title: string
  fields: FieldDef[]
  initial?: Record<string, string>
  action: (values: Record<string, string>) => Promise<Result>
  receipt?: boolean
  submitLabel: string
  note?: string
  showResult?: boolean
  onClose: () => void
}) {
  const router = useRouter()
  const biz = useBusiness()
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map(f => [f.key, initial?.[f.key] ?? (f.type === 'select' && f.required ? f.options?.[0] ?? '' : '')])),
  )
  const [file, setFile] = useState<File | null>(null)
  const [err, setErr] = useState('')
  const [stage, setStage] = useState('')
  const [pending, start] = useTransition()
  const set = (k: string, v: string) => setValues(s => ({ ...s, [k]: v }))
  const optionLabel = (f: FieldDef, o: string) =>
    f.key === 'meta.business' ? (o === '' ? 'General / not sure' : biz?.names[o as keyof typeof biz.names] ?? o) : f.optionLabels?.[o] ?? o

  const pickFile = (f: File | null) => {
    setErr('')
    if (f && !RECEIPT_TYPES.includes(f.type)) {
      setErr('Receipts must be a photo (JPG, PNG, WebP, HEIC) or a PDF.')
      return setFile(null)
    }
    if (f && f.size > RECEIPT_MAX_BYTES) {
      setErr('That file is bigger than 5 MB. Take a smaller photo and try again.')
      return setFile(null)
    }
    setFile(f)
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setErr('')
    start(async () => {
      try {
        const out = { ...values }
        if (receipt && file) {
          setStage('Uploading receipt…')
          const up = await receiptUploadUrl(file.type, file.size)
          if (!('url' in up)) return setErr(up.message)
          const body = new FormData()
          body.append('cacheControl', '3600')
          body.append('', file)
          const res = await fetch(up.url, { method: 'PUT', body, headers: { 'x-upsert': 'false' } })
          if (!res.ok) return setErr('The receipt upload failed. Check your connection and try again.')
          out['meta.receipt_path'] = up.path
        }
        setStage('Saving…')
        const r = await action(out)
        if (!r.ok) return setErr(r.message)
        onClose()
        router.refresh()
        if (showResult && r.message) setTimeout(() => alert(r.message), 50)
      } catch {
        setErr('Something went wrong — check your connection and try again.')
      } finally {
        setStage('')
      }
    })
  }

  return (
    <Modal title={title} onClose={onClose}>
      <form className="form-grid two" onSubmit={submit}>
        {note ? <p className="cap wide" style={{ margin: 0 }}>{note}</p> : null}
        {fields.map(f => {
          const id = `hr-${f.key}`
          const wide = f.type === 'textarea' || f.key === 'title'
          return (
            <label key={f.key} className={`field${wide ? ' wide' : ''}`} htmlFor={id}>
              <span>{f.label}{f.required ? ' *' : ''}</span>
              {f.type === 'textarea' ? (
                <textarea id={id} className="login-input" rows={3} value={values[f.key]} onChange={e => set(f.key, e.target.value)} />
              ) : f.type === 'select' ? (
                <select id={id} className="login-input" value={values[f.key]} onChange={e => set(f.key, e.target.value)}>
                  {(f.options ?? []).map(o => <option key={o || '-'} value={o}>{optionLabel(f, o)}</option>)}
                </select>
              ) : (
                <>
                  <input
                    id={id}
                    className="login-input"
                    type={f.type}
                    step={f.type === 'number' ? '0.01' : undefined}
                    min={f.type === 'number' ? 0 : undefined}
                    inputMode={f.type === 'number' ? 'decimal' : undefined}
                    list={f.suggestions ? `${id}-list` : undefined}
                    value={values[f.key]}
                    onChange={e => set(f.key, e.target.value)}
                  />
                  {f.suggestions ? (
                    <datalist id={`${id}-list`}>{f.suggestions.map(s => <option key={s} value={s} />)}</datalist>
                  ) : null}
                </>
              )}
            </label>
          )
        })}
        {receipt ? (
          <label className="field wide" htmlFor="hr-receipt">
            <span>Receipt photo or PDF (optional, up to 5 MB)</span>
            <input id="hr-receipt" className="login-input" type="file" accept="image/*,application/pdf"
              onChange={e => pickFile(e.target.files?.[0] ?? null)} />
          </label>
        ) : null}
        {err ? <p className="login-error wide">{err}</p> : null}
        <div className="btnrow end wide">
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn" disabled={pending}>{pending ? stage || 'Saving…' : submitLabel}</button>
        </div>
      </form>
    </Modal>
  )
}
