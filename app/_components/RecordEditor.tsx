'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Icon from './Icon'
import Modal from './Modal'
import { RECORD_FORMS, readField, type EditableRecord } from '@/lib/record-fields'
import { deleteRecord, saveRecord } from '@/app/_actions/records'
import { useBusiness } from './BusinessSwitch'

// "Add new" button + Edit/Delete buttons for a row. Pages render these only for
// users with edit rights; the server re-checks those rights on every save.

export function AddButton({ tab }: { tab: string }) {
  const [open, setOpen] = useState(false)
  const form = RECORD_FORMS[tab]
  if (!form) return null
  return (
    <>
      <button className="btn sm" onClick={() => setOpen(true)}>
        <Icon name="plus" size={14} /> Add {form.noun}
      </button>
      {open ? <RecordForm tab={tab} record={null} onClose={() => setOpen(false)} /> : null}
    </>
  )
}

export function RowActions({ tab, record, compact }: { tab: string; record: EditableRecord; compact?: boolean }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [pending, start] = useTransition()
  const form = RECORD_FORMS[tab]
  if (!form) return null
  const del = () => {
    if (!confirm(`Delete "${record.title}"? This can't be undone.`)) return
    start(async () => {
      const r = await deleteRecord(tab, record.id)
      if (!r.ok) alert(r.message)
      router.refresh()
    })
  }
  return (
    <span className={`row-actions${compact ? ' compact' : ''}`}>
      <button className="iconbtn" onClick={() => setOpen(true)} title="Edit" aria-label={`Edit ${record.title}`}>
        <Icon name="edit" size={15} />
      </button>
      <button className="iconbtn danger" onClick={del} disabled={pending} title="Delete" aria-label={`Delete ${record.title}`}>
        <Icon name="trash" size={15} />
      </button>
      {open ? <RecordForm tab={tab} record={record} onClose={() => setOpen(false)} /> : null}
    </span>
  )
}

function RecordForm({ tab, record, onClose }: { tab: string; record: EditableRecord | null; onClose: () => void }) {
  const router = useRouter()
  const form = RECORD_FORMS[tab]
  const biz = useBusiness()
  // A new row starts in the business being viewed (or General under "All businesses").
  const initial = (key: string) =>
    key === 'status' ? form.defaultStatus : key === 'meta.business' && biz && biz.current !== 'all' ? biz.current : ''
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(form.fields.map(f => [f.key, record ? readField(record, f.key) : initial(f.key)])),
  )
  const optionLabel = (f: (typeof form.fields)[number], o: string) =>
    f.key === 'meta.business' ? (o === '' ? 'General (all businesses)' : biz?.names[o as keyof typeof biz.names] ?? o) : f.optionLabels?.[o] ?? o
  const [err, setErr] = useState('')
  const [pending, start] = useTransition()
  const set = (k: string, v: string) => setValues(s => ({ ...s, [k]: v }))

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setErr('')
    start(async () => {
      const r = await saveRecord(tab, record ? record.id : null, values)
      if (!r.ok) return setErr(r.message)
      onClose()
      router.refresh()
    })
  }

  return (
    <Modal title={record ? `Edit ${form.noun}` : `Add ${form.noun}`} onClose={onClose}>
      <form className="form-grid two" onSubmit={submit}>
        {form.fields.map(f => {
          const id = `f-${tab}-${f.key}`
          const wide = f.type === 'textarea' || f.key === 'title'
          return (
            <label key={f.key} className={`field${wide ? ' wide' : ''}`} htmlFor={id}>
              <span>{f.label}{f.required ? ' *' : ''}</span>
              {f.type === 'textarea' ? (
                <textarea id={id} className="login-input" rows={3} value={values[f.key]} onChange={e => set(f.key, e.target.value)} />
              ) : f.type === 'select' ? (
                <select id={id} className="login-input" value={values[f.key]} onChange={e => set(f.key, e.target.value)}>
                  {[...new Set([...(f.options ?? []), values[f.key]].filter(o => o !== undefined && o !== null))]
                    .filter(o => o !== '' || (f.options ?? []).includes(''))
                    .map(o => (
                      <option key={o || '-'} value={o}>{optionLabel(f, o)}</option>
                    ))}
                </select>
              ) : (
                <>
                  <input
                    id={id}
                    className="login-input"
                    type={f.type === 'time' ? 'time' : f.type}
                    step={f.type === 'number' ? '0.01' : undefined}
                    min={f.type === 'number' ? 0 : undefined}
                    inputMode={f.type === 'number' ? 'decimal' : undefined}
                    list={f.suggestions ? `${id}-list` : undefined}
                    value={values[f.key]}
                    onChange={e => set(f.key, e.target.value)}
                    autoFocus={f.key === 'title'}
                  />
                  {f.suggestions ? (
                    <datalist id={`${id}-list`}>
                      {f.suggestions.map(s => <option key={s} value={s} />)}
                    </datalist>
                  ) : null}
                </>
              )}
            </label>
          )
        })}
        {err ? <p className="login-error wide">{err}</p> : null}
        <div className="btnrow end wide">
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn" disabled={pending}>{pending ? 'Saving…' : record ? 'Save' : 'Add'}</button>
        </div>
      </form>
    </Modal>
  )
}
