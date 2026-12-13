'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Icon from '@/app/_components/Icon'
import Modal from '@/app/_components/Modal'
import { useBusiness } from '@/app/_components/BusinessSwitch'
import { RECORD_FORMS, readField, type EditableRecord } from '@/lib/record-fields'
import {
  saveAppointment, setAppointmentStatus, deleteAppointment,
  saveReminder, deleteReminder, markReminderDone, disconnectGoogleAction, type CalResult,
} from '@/app/_actions/calendar'

// Add / Edit forms and row buttons for Appointments and Reminders. Same look as the
// standard editor (RecordEditor), but saving goes through app/_actions/calendar.ts so
// Google Calendar sync and repeating reminders always work.

type Tab = 'appointments' | 'reminders'

function CalForm({
  tab, record, defaults, suggest, extra, onClose,
}: {
  tab: Tab
  record: EditableRecord | null
  defaults?: Record<string, string>
  suggest?: Record<string, string[]>
  extra?: { lead_id?: string; customer_id?: string }
  onClose: (saved: boolean) => void
}) {
  const router = useRouter()
  const form = RECORD_FORMS[tab]
  const biz = useBusiness()
  const initial = (key: string) => {
    if (defaults?.[key] !== undefined) return defaults[key]
    if (key === 'status') return form.defaultStatus
    if (key === 'meta.business' && biz && biz.current !== 'all') return biz.current
    if (key === 'meta.duration_min') return '60'
    if (key === 'meta.for') return 'me'
    if (key === 'meta.repeat') return 'none'
    return ''
  }
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(form.fields.map(f => [f.key, record ? readField(record, f.key) || (f.key === 'meta.repeat' ? 'none' : '') : initial(f.key)])),
  )
  const [err, setErr] = useState('')
  const [pending, start] = useTransition()
  const set = (k: string, v: string) => setValues(s => ({ ...s, [k]: v }))
  const optionLabel = (f: (typeof form.fields)[number], o: string) =>
    f.key === 'meta.business' ? (o === '' ? 'General (all businesses)' : biz?.names[o as keyof typeof biz.names] ?? o) : f.optionLabels?.[o] ?? o

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setErr('')
    start(async () => {
      const r = tab === 'appointments'
        ? await saveAppointment(record ? record.id : null, values, extra)
        : await saveReminder(record ? record.id : null, values)
      if (!r.ok) return setErr(r.message)
      if (r.note) alert(r.note)
      onClose(true)
      router.refresh()
    })
  }

  return (
    <Modal title={record ? `Edit ${form.noun}` : `Add ${form.noun}`} onClose={() => onClose(false)}>
      <form className="form-grid two" onSubmit={submit}>
        {form.fields.map(f => {
          const id = `cal-${tab}-${f.key}`
          const wide = f.type === 'textarea' || f.key === 'title'
          const list = [...(f.suggestions ?? []), ...(suggest?.[f.key] ?? [])]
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
                    type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : f.type === 'time' ? 'time' : f.key.endsWith('email') ? 'email' : f.key.endsWith('phone') ? 'tel' : 'text'}
                    min={f.type === 'number' ? 0 : undefined}
                    step={f.type === 'number' ? 5 : undefined}
                    inputMode={f.type === 'number' ? 'numeric' : undefined}
                    list={list.length ? `${id}-list` : undefined}
                    value={values[f.key]}
                    onChange={e => set(f.key, e.target.value)}
                    autoFocus={f.key === 'title'}
                  />
                  {list.length ? (
                    <datalist id={`${id}-list`}>{[...new Set(list)].map(s => <option key={s} value={s} />)}</datalist>
                  ) : null}
                </>
              )}
            </label>
          )
        })}
        {err ? <p className="login-error wide">{err}</p> : null}
        <div className="btnrow end wide">
          <button type="button" className="btn ghost" onClick={() => onClose(false)}>Cancel</button>
          <button className="btn" disabled={pending}>{pending ? 'Saving…' : record ? 'Save' : 'Add'}</button>
        </div>
      </form>
    </Modal>
  )
}

/**
 * "+ Appointment" button. `defaults` pre-fills fields (e.g. a day picked on the
 * calendar, or a prefill link from the CRM). `autoOpen` opens it straight away, and
 * `closeTo` is where to go afterwards (to clear ?new=1 from the address bar).
 */
export function AddAppointment({
  label = 'Add appointment', defaults, extra, autoOpen, closeTo, ghost,
}: {
  label?: string
  defaults?: Record<string, string>
  extra?: { lead_id?: string; customer_id?: string }
  autoOpen?: boolean
  closeTo?: string
  ghost?: boolean
}) {
  const router = useRouter()
  const [open, setOpen] = useState(!!autoOpen)
  return (
    <>
      <button className={`btn sm${ghost ? ' ghost' : ''}`} onClick={() => setOpen(true)}>
        <Icon name="plus" size={14} /> {label}
      </button>
      {open ? (
        <CalForm tab="appointments" record={null} defaults={defaults} extra={extra}
          onClose={() => { setOpen(false); if (closeTo) router.replace(closeTo, { scroll: false }) }} />
      ) : null}
    </>
  )
}

/** Opens the Edit form for one appointment straight away (from ?edit=<id>). */
export function EditAppointmentNow({ record, closeTo }: { record: EditableRecord; closeTo: string }) {
  const router = useRouter()
  const [open, setOpen] = useState(true)
  if (!open) return null
  return <CalForm tab="appointments" record={record} onClose={() => { setOpen(false); router.replace(closeTo, { scroll: false }) }} />
}

function useRun() {
  const router = useRouter()
  const [pending, start] = useTransition()
  const run = (fn: () => Promise<CalResult>, confirmText?: string) => {
    if (confirmText && !confirm(confirmText)) return
    start(async () => {
      const r = await fn()
      if (!r.ok) alert(r.message)
      else if (r.note) alert(r.note)
      router.refresh()
    })
  }
  return { pending, run }
}

/** Row buttons for an appointment: quick status buttons, Edit and Delete. */
export function AppointmentActions({ record }: { record: EditableRecord }) {
  const [open, setOpen] = useState(false)
  const { pending, run } = useRun()
  const status = (record.status || '').toLowerCase()
  return (
    <span className="row-actions cal-actions">
      {status === 'scheduled' ? (
        <>
          <button className="btn sm ghost" disabled={pending} onClick={() => run(() => setAppointmentStatus(record.id, 'done'))}>Mark done</button>
          <button className="btn sm ghost" disabled={pending} onClick={() => run(() => setAppointmentStatus(record.id, 'no-show'))}>No-show</button>
          <button className="btn sm ghost" disabled={pending}
            onClick={() => run(() => setAppointmentStatus(record.id, 'cancelled'), `Cancel "${record.title}"?`)}>Cancel</button>
        </>
      ) : (
        <button className="btn sm ghost" disabled={pending} onClick={() => run(() => setAppointmentStatus(record.id, 'scheduled'))}>Re-open</button>
      )}
      <button className="iconbtn" onClick={() => setOpen(true)} title="Edit" aria-label={`Edit ${record.title}`}>
        <Icon name="edit" size={15} />
      </button>
      <button className="iconbtn danger" disabled={pending} title="Delete" aria-label={`Delete ${record.title}`}
        onClick={() => run(() => deleteAppointment(record.id), `Delete "${record.title}"? This can't be undone.`)}>
        <Icon name="trash" size={15} />
      </button>
      {open ? <CalForm tab="appointments" record={record} onClose={() => setOpen(false)} /> : null}
    </span>
  )
}

/** "Add reminder" button. `suggest` adds usernames to the "For whom" pick-list. */
export function AddReminder({ suggest, defaults }: { suggest?: Record<string, string[]>; defaults?: Record<string, string> }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button className="btn sm" onClick={() => setOpen(true)}><Icon name="plus" size={14} /> Add reminder</button>
      {open ? <CalForm tab="reminders" record={null} suggest={suggest} defaults={defaults} onClose={() => setOpen(false)} /> : null}
    </>
  )
}

/** Row buttons for a reminder. Everyone who may tick it gets "Done"; editors also Edit / Delete. */
export function ReminderActions({ record, canEdit, canTick, suggest }: { record: EditableRecord; canEdit: boolean; canTick: boolean; suggest?: Record<string, string[]> }) {
  const [open, setOpen] = useState(false)
  const { pending, run } = useRun()
  const done = (record.status || '').toLowerCase() === 'done'
  return (
    <span className="row-actions cal-actions">
      {canTick && !done ? (
        <button className="btn sm ghost" disabled={pending} onClick={() => run(() => markReminderDone(record.id))}>✓ Done</button>
      ) : null}
      {canEdit ? (
        <>
          <button className="iconbtn" onClick={() => setOpen(true)} title="Edit" aria-label={`Edit ${record.title}`}><Icon name="edit" size={15} /></button>
          <button className="iconbtn danger" disabled={pending} title="Delete" aria-label={`Delete ${record.title}`}
            onClick={() => run(() => deleteReminder(record.id), `Delete "${record.title}"? This can't be undone.`)}>
            <Icon name="trash" size={15} />
          </button>
        </>
      ) : null}
      {open ? <CalForm tab="reminders" record={record} suggest={suggest} onClose={() => setOpen(false)} /> : null}
    </span>
  )
}

/** Small "✓" used in the bell dropdown. */
export function TickReminder({ id, title }: { id: number; title: string }) {
  const { pending, run } = useRun()
  return (
    <button type="button" className="rb-tick" disabled={pending} title="Mark done" aria-label={`Mark "${title}" done`}
      onClick={() => run(() => markReminderDone(id))}>✓</button>
  )
}

export function DisconnectGoogle() {
  const { pending, run } = useRun()
  return (
    <button className="btn sm ghost" disabled={pending}
      onClick={() => run(disconnectGoogleAction, 'Disconnect Google Calendar? New appointments will stop being copied there.')}>
      {pending ? 'Working…' : 'Disconnect'}
    </button>
  )
}
