'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Icon from '@/app/_components/Icon'
import Modal from '@/app/_components/Modal'
import {
  deleteCpd, deleteHolding, deleteLicence, markCommissionReceived,
  saveCpd, saveCpdTarget, saveHolding, saveLicence, type CpdInput, type LicenceInput,
} from '@/app/_actions/unit-trust'
import { FUND_TYPES, LICENCE_STATUSES, TXN_LABEL, TXN_TYPES, workOutCommission, type HoldingInput } from '@/lib/unit-trust'

// The Unit Trust tab's buttons and forms. The server re-checks rights on every save.

type Result = { ok: boolean; message: string }
export type ClientOption = { id: number; title: string }

const NEW = '__new__'

/** Today in Malaysia time (UTC+8), YYYY-MM-DD. */
const todayMYT = () => new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10)
/** Same day, n months later (clamped to the month's last day). */
function plusMonths(iso: string, n: number): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return ''
  const [y, m, d] = iso.split('-').map(Number)
  const first = new Date(Date.UTC(y, m - 1 + n, 1))
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate()
  return new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(d, last))).toISOString().slice(0, 10)
}

/** Run a server action, show its message on failure, refresh the page. */
function useRun() {
  const router = useRouter()
  const [pending, start] = useTransition()
  const run = (fn: () => Promise<Result>, after?: (r: Result) => void) =>
    start(async () => {
      const r = await fn()
      if (!r.ok) alert(r.message)
      after?.(r)
      router.refresh()
    })
  return { pending, run }
}

// ── Record a sale / top-up ────────────────────────────────────────────────────

type SaleProps = {
  clients: ClientOption[]
  funds: string[]
  defaults: { salesCharge: number; share: number }
  presetCustomerId?: number | null
  presetName?: string
}

/** "Record a sale/top-up" button (optionally preset to one client). */
export function SaleButton({ label = 'Record a sale', small, ...p }: SaleProps & { label?: string; small?: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className={small ? 'btn sm ghost ut-mini' : 'btn sm'} onClick={() => setOpen(true)}>
        {small ? null : <Icon name="plus" size={14} />} {label}
      </button>
      {open ? <SaleForm {...p} record={null} onClose={() => setOpen(false)} /> : null}
    </>
  )
}

/** Edit + Delete for one holding row. */
export function HoldingActions({ record, ...p }: SaleProps & { record: HoldingInput }) {
  const [open, setOpen] = useState(false)
  const { pending, run } = useRun()
  const del = () => {
    if (!confirm(`Delete this ${record.fund} record for ${record.clientName}? A commission still waiting in Cash In is removed too. This can't be undone.`)) return
    run(() => deleteHolding(record.id!), r => r.ok && r.message !== 'Deleted.' && alert(r.message))
  }
  return (
    <span className="row-actions compact">
      <button className="iconbtn" onClick={() => setOpen(true)} title="Edit" aria-label={`Edit ${record.fund} for ${record.clientName}`}>
        <Icon name="edit" size={15} />
      </button>
      <button className="iconbtn danger" onClick={del} disabled={pending} title="Delete" aria-label={`Delete ${record.fund} for ${record.clientName}`}>
        <Icon name="trash" size={15} />
      </button>
      {open ? <SaleForm {...p} record={record} onClose={() => setOpen(false)} /> : null}
    </span>
  )
}

function SaleForm({ clients, funds, defaults, presetCustomerId, presetName, record, onClose }: SaleProps & { record: HoldingInput | null; onClose: () => void }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [err, setErr] = useState('')
  const today = todayMYT()

  const startClient = record?.customerId ?? presetCustomerId ?? null
  const known = startClient && clients.some(c => c.id === startClient)
  const [pick, setPick] = useState<string>(known ? String(startClient) : record || presetName ? NEW : clients.length ? '' : NEW)
  const [newName, setNewName] = useState(known ? '' : record?.clientName ?? presetName ?? '')
  const [fund, setFund] = useState(record?.fund ?? '')
  const [fundType, setFundType] = useState(record?.fundType ?? '')
  const [txn, setTxn] = useState(record?.txn ?? (startClient ? 'top-up' : 'initial'))
  const [amount, setAmount] = useState(record ? String(record.amount) : '')
  const [date, setDate] = useState(record?.date || today)
  const [charge, setCharge] = useState(String(record ? record.salesCharge : defaults.salesCharge))
  const [share, setShare] = useState(String(record ? record.share : defaults.share))
  const [manual, setManual] = useState(record?.commissionManual ?? false)
  const [typed, setTyped] = useState(record?.commissionManual ? String(record.commission) : '')
  const [review, setReview] = useState(record?.reviewDate || plusMonths(record?.date || today, 12))
  const [reviewTouched, setReviewTouched] = useState(!!record)
  const [notes, setNotes] = useState(record?.notes ?? '')

  const worked = workOutCommission(Number(amount) || 0, Number(charge) || 0, Number(share) || 0, txn)
  const commission = txn === 'redeem' ? 0 : manual ? Number(typed) || 0 : worked

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setErr('')
    const input: HoldingInput = {
      id: record?.id,
      customerId: pick && pick !== NEW ? Number(pick) : null,
      clientName: pick === NEW ? newName : '',
      fund, fundType, txn,
      amount: Number(amount),
      date,
      salesCharge: Number(charge),
      share: Number(share),
      commission,
      commissionManual: manual && txn !== 'redeem',
      reviewDate: review,
      notes,
    }
    start(async () => {
      const r = await saveHolding(input)
      if (!r.ok) return setErr(r.message)
      router.refresh()
      onClose()
    })
  }

  return (
    <Modal title={record ? 'Edit unit trust record' : 'Record a sale / top-up'} onClose={onClose}>
      <form className="form-grid two" onSubmit={submit}>
        <label className="field wide" htmlFor="ut-client">
          <span>Client *</span>
          <select id="ut-client" className="login-input" value={pick} onChange={e => setPick(e.target.value)}>
            <option value="" disabled>Pick a client…</option>
            {clients.map(c => <option key={c.id} value={String(c.id)}>{c.title}</option>)}
            <option value={NEW}>+ New client (type the name)</option>
          </select>
        </label>
        {pick === NEW ? (
          <label className="field wide" htmlFor="ut-newname">
            <span>New client's name *</span>
            <input id="ut-newname" className="login-input" value={newName} onChange={e => setNewName(e.target.value)} autoFocus />
            <small className="ut-hint">They are added to Customers (Unit Trust) when you save.</small>
          </label>
        ) : null}

        <label className="field" htmlFor="ut-fund">
          <span>Fund *</span>
          <input id="ut-fund" className="login-input" list="ut-fund-list" value={fund} onChange={e => setFund(e.target.value)} placeholder="Fund name as on the form" />
          <datalist id="ut-fund-list">{funds.map(f => <option key={f} value={f} />)}</datalist>
        </label>
        <label className="field" htmlFor="ut-type">
          <span>Fund type</span>
          <select id="ut-type" className="login-input" value={fundType} onChange={e => setFundType(e.target.value)}>
            <option value="">—</option>
            {FUND_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>

        <label className="field" htmlFor="ut-txn">
          <span>Transaction</span>
          <select id="ut-txn" className="login-input" value={txn} onChange={e => setTxn(e.target.value)}>
            {TXN_TYPES.map(t => <option key={t} value={t}>{TXN_LABEL[t]}</option>)}
          </select>
        </label>
        <label className="field" htmlFor="ut-amount">
          <span>Amount (RM) *</span>
          <input id="ut-amount" className="login-input" type="number" step="0.01" min={0} inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} />
        </label>

        <label className="field" htmlFor="ut-date">
          <span>Date *</span>
          <input
            id="ut-date" className="login-input" type="date" value={date}
            onChange={e => {
              setDate(e.target.value)
              if (!reviewTouched) setReview(plusMonths(e.target.value, 12))
            }}
          />
        </label>
        <label className="field" htmlFor="ut-review">
          <span>Next review</span>
          <input id="ut-review" className="login-input" type="date" value={review} onChange={e => { setReview(e.target.value); setReviewTouched(true) }} />
        </label>

        {txn === 'redeem' ? (
          <p className="ut-hint wide">A redeem lowers the client's total and earns no commission.</p>
        ) : (
          <>
            <label className="field" htmlFor="ut-charge">
              <span>Sales charge %</span>
              <input id="ut-charge" className="login-input" type="number" step="0.01" min={0} max={100} inputMode="decimal" value={charge} onChange={e => setCharge(e.target.value)} />
            </label>
            <label className="field" htmlFor="ut-share">
              <span>Your share %</span>
              <input id="ut-share" className="login-input" type="number" step="0.01" min={0} max={100} inputMode="decimal" value={share} onChange={e => setShare(e.target.value)} />
            </label>
            <label className="field wide" htmlFor="ut-comm">
              <span>Commission (RM)</span>
              <input
                id="ut-comm" className="login-input" type="number" step="0.01" min={0} inputMode="decimal"
                value={manual ? typed : worked.toFixed(2)}
                onChange={e => { setManual(true); setTyped(e.target.value) }}
              />
              <small className="ut-hint">
                {manual ? (
                  <>Typed by you. <button type="button" className="ut-linkbtn" onClick={() => { setManual(false); setTyped('') }}>Work it out again ({worked.toFixed(2)})</button></>
                ) : (
                  <>Amount × sales charge × your share. Type over it to change it.</>
                )}
                {commission > 0 ? ' Goes into Cash In as waiting.' : ''}
              </small>
            </label>
          </>
        )}

        <label className="field wide" htmlFor="ut-notes">
          <span>Notes</span>
          <textarea id="ut-notes" className="login-input" rows={2} value={notes} onChange={e => setNotes(e.target.value)} />
        </label>
        {err ? <p className="login-error wide">{err}</p> : null}
        <div className="btnrow end wide">
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn" disabled={pending}>{pending ? 'Saving…' : record ? 'Save' : 'Record it'}</button>
        </div>
      </form>
    </Modal>
  )
}

// ── Commission: mark received ─────────────────────────────────────────────────

export function MarkReceivedButton({ cashInId }: { cashInId: number }) {
  const { pending, run } = useRun()
  return (
    <button type="button" className="btn sm ut-mini" disabled={pending} onClick={() => run(() => markCommissionReceived(cashInId))}>
      {pending ? 'Saving…' : 'Mark received'}
    </button>
  )
}

// ── Licences ──────────────────────────────────────────────────────────────────

export function LicenceButton() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className="btn sm" onClick={() => setOpen(true)}><Icon name="plus" size={14} /> Add licence</button>
      {open ? <LicenceForm record={null} onClose={() => setOpen(false)} /> : null}
    </>
  )
}

export function LicenceActions({ record }: { record: LicenceInput }) {
  const [open, setOpen] = useState(false)
  const { pending, run } = useRun()
  return (
    <span className="row-actions compact">
      <button className="iconbtn" onClick={() => setOpen(true)} title="Edit" aria-label={`Edit ${record.title}`}><Icon name="edit" size={15} /></button>
      <button
        className="iconbtn danger" disabled={pending} title="Delete" aria-label={`Delete ${record.title}`}
        onClick={() => confirm(`Delete "${record.title}" and its renewal reminders? This can't be undone.`) && run(() => deleteLicence(record.id!))}
      ><Icon name="trash" size={15} /></button>
      {open ? <LicenceForm record={record} onClose={() => setOpen(false)} /> : null}
    </span>
  )
}

function LicenceForm({ record, onClose }: { record: LicenceInput | null; onClose: () => void }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [err, setErr] = useState('')
  const [v, setV] = useState<LicenceInput>(record ?? { title: 'UTS Consultant licence', number: '', body: 'FIMM', expiry: '', status: 'active', notes: '' })
  const set = (k: keyof LicenceInput, val: string) => setV(s => ({ ...s, [k]: val }))
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setErr('')
    start(async () => {
      const r = await saveLicence(v)
      if (!r.ok) return setErr(r.message)
      router.refresh()
      onClose()
    })
  }
  return (
    <Modal title={record ? 'Edit licence' : 'Add licence'} onClose={onClose}>
      <form className="form-grid two" onSubmit={submit}>
        <label className="field wide" htmlFor="ut-l-title"><span>Licence *</span>
          <input id="ut-l-title" className="login-input" value={v.title} onChange={e => set('title', e.target.value)} />
        </label>
        <label className="field" htmlFor="ut-l-no"><span>Licence number</span>
          <input id="ut-l-no" className="login-input" value={v.number} onChange={e => set('number', e.target.value)} />
        </label>
        <label className="field" htmlFor="ut-l-body"><span>Issued by</span>
          <input id="ut-l-body" className="login-input" value={v.body} onChange={e => set('body', e.target.value)} />
        </label>
        <label className="field" htmlFor="ut-l-exp"><span>Expiry date *</span>
          <input id="ut-l-exp" className="login-input" type="date" value={v.expiry} onChange={e => set('expiry', e.target.value)} />
        </label>
        <label className="field" htmlFor="ut-l-st"><span>Status</span>
          <select id="ut-l-st" className="login-input" value={v.status} onChange={e => set('status', e.target.value)}>
            {LICENCE_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <label className="field wide" htmlFor="ut-l-notes"><span>Notes</span>
          <textarea id="ut-l-notes" className="login-input" rows={2} value={v.notes} onChange={e => set('notes', e.target.value)} />
        </label>
        <p className="ut-hint wide">Saving sets reminders 60, 30 and 7 days before expiry (9:00 am).</p>
        {err ? <p className="login-error wide">{err}</p> : null}
        <div className="btnrow end wide">
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn" disabled={pending}>{pending ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </Modal>
  )
}

// ── CPD ───────────────────────────────────────────────────────────────────────

export function CpdButton() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className="btn sm" onClick={() => setOpen(true)}><Icon name="plus" size={14} /> Add CPD</button>
      {open ? <CpdForm record={null} onClose={() => setOpen(false)} /> : null}
    </>
  )
}

export function CpdActions({ record }: { record: CpdInput }) {
  const [open, setOpen] = useState(false)
  const { pending, run } = useRun()
  return (
    <span className="row-actions compact">
      <button className="iconbtn" onClick={() => setOpen(true)} title="Edit" aria-label={`Edit ${record.title}`}><Icon name="edit" size={15} /></button>
      <button
        className="iconbtn danger" disabled={pending} title="Delete" aria-label={`Delete ${record.title}`}
        onClick={() => confirm(`Delete "${record.title}"? This can't be undone.`) && run(() => deleteCpd(record.id!))}
      ><Icon name="trash" size={15} /></button>
      {open ? <CpdForm record={record} onClose={() => setOpen(false)} /> : null}
    </span>
  )
}

function CpdForm({ record, onClose }: { record: CpdInput | null; onClose: () => void }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [err, setErr] = useState('')
  const [title, setTitle] = useState(record?.title ?? '')
  const [date, setDate] = useState(record?.date ?? todayMYT())
  const [points, setPoints] = useState(record ? String(record.points) : '')
  const [provider, setProvider] = useState(record?.provider ?? '')
  const [notes, setNotes] = useState(record?.notes ?? '')
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setErr('')
    start(async () => {
      const r = await saveCpd({ id: record?.id, title, date, points: Number(points), provider, notes })
      if (!r.ok) return setErr(r.message)
      router.refresh()
      onClose()
    })
  }
  return (
    <Modal title={record ? 'Edit CPD' : 'Add CPD'} onClose={onClose}>
      <form className="form-grid two" onSubmit={submit}>
        <label className="field wide" htmlFor="ut-c-title"><span>Course or talk *</span>
          <input id="ut-c-title" className="login-input" value={title} onChange={e => setTitle(e.target.value)} autoFocus />
        </label>
        <label className="field" htmlFor="ut-c-date"><span>Date attended *</span>
          <input id="ut-c-date" className="login-input" type="date" value={date} onChange={e => setDate(e.target.value)} />
        </label>
        <label className="field" htmlFor="ut-c-pts"><span>CPD points *</span>
          <input id="ut-c-pts" className="login-input" type="number" step="0.5" min={0} inputMode="decimal" value={points} onChange={e => setPoints(e.target.value)} />
        </label>
        <label className="field wide" htmlFor="ut-c-prov"><span>Provider</span>
          <input id="ut-c-prov" className="login-input" value={provider} onChange={e => setProvider(e.target.value)} />
        </label>
        <label className="field wide" htmlFor="ut-c-notes"><span>Notes</span>
          <textarea id="ut-c-notes" className="login-input" rows={2} value={notes} onChange={e => setNotes(e.target.value)} />
        </label>
        {err ? <p className="login-error wide">{err}</p> : null}
        <div className="btnrow end wide">
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn" disabled={pending}>{pending ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </Modal>
  )
}

/** Admin only: change the yearly CPD target. */
export function CpdTargetForm({ target }: { target: number }) {
  const [v, setV] = useState(String(target))
  const { pending, run } = useRun()
  return (
    <form className="ut-target" onSubmit={e => { e.preventDefault(); run(() => saveCpdTarget(Number(v))) }}>
      <label htmlFor="ut-target">Yearly target</label>
      <input id="ut-target" className="login-input" type="number" min={0} step="0.5" value={v} onChange={e => setV(e.target.value)} />
      <button className="btn sm ghost" disabled={pending || v === String(target)}>{pending ? 'Saving…' : 'Set'}</button>
    </form>
  )
}
