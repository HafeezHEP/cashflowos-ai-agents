'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { createPortalUser, resetPassword, setDisabled } from './actions'

export type PortalCustomer = { id: number; name: string; company: string }
export type PortalUser = { id: number; username: string; displayName: string; customer: string; disabled: boolean; lastLoginAt: string | null }

// Admin card: give a customer their own login to the customer portal (they see only
// their own quotes, invoices and balance), and switch those logins off or reset them.
export default function PortalLogins({ customers, users }: { customers: PortalCustomer[]; users: PortalUser[] }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [form, setForm] = useState({ customerId: '', username: '', displayName: '', password: '' })
  const [msg, setMsg] = useState('')
  const run = (fn: () => Promise<{ ok: boolean; message: string }>, after?: () => void) =>
    start(async () => {
      const r = await fn()
      setMsg(r.message)
      if (r.ok) { after?.(); router.refresh() }
    })

  return (
    <div className="card" style={{ marginTop: 18 }}>
      <div className="card-head"><h2 style={{ margin: 0, fontSize: 16 }}>Customer portal logins</h2></div>
      <p className="cap" style={{ margin: '0 0 12px' }}>
        A customer login opens <b>only</b> the customer portal: that customer&apos;s own quotes, invoices and balance, and an
        &quot;Accept quote&quot; button. It can&apos;t see anything else in the app.
      </p>

      <form
        className="form-grid two"
        onSubmit={e => {
          e.preventDefault()
          run(() => createPortalUser({ ...form, customerId: Number(form.customerId) }), () => setForm({ customerId: '', username: '', displayName: '', password: '' }))
        }}
      >
        <label className="field"><span>Customer *</span>
          <select className="login-input" value={form.customerId} onChange={e => setForm(f => ({ ...f, customerId: e.target.value }))}>
            <option value="">Pick a customer…</option>
            {customers.map(c => <option key={c.id} value={c.id}>{c.company}{c.name !== c.company ? ` — ${c.name}` : ''}</option>)}
          </select>
        </label>
        <label className="field"><span>Name shown to them</span>
          <input className="login-input" value={form.displayName} onChange={e => setForm(f => ({ ...f, displayName: e.target.value }))} placeholder="e.g. Mr Lai" />
        </label>
        <label className="field"><span>Username *</span>
          <input className="login-input" value={form.username} onChange={e => setForm(f => ({ ...f, username: e.target.value }))} placeholder="e.g. laiholdings" autoCapitalize="none" />
        </label>
        <label className="field"><span>Temporary password * (8+ characters)</span>
          <input className="login-input" type="text" value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} autoComplete="off" />
        </label>
        <div className="btnrow end wide"><button className="btn sm" disabled={pending}>{pending ? 'Saving…' : 'Create customer login'}</button></div>
      </form>
      {msg ? <p className="cap" role="status" style={{ marginTop: 10 }}>{msg}</p> : null}

      {users.length ? (
        <table className="tbl" style={{ marginTop: 14 }}>
          <thead><tr><th>Login</th><th>Customer</th><th>Last sign-in</th><th>Status</th><th aria-label="Actions" /></tr></thead>
          <tbody>
            {users.map(u => (
              <tr key={u.id}>
                <td data-label="Login">{u.displayName} <span className="cap">@{u.username}</span></td>
                <td data-label="Customer">{u.customer}</td>
                <td data-label="Last sign-in">{u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString('en-MY', { dateStyle: 'medium', timeStyle: 'short' }) : 'Never'}</td>
                <td data-label="Status"><span className={`pill ${u.disabled ? 'nurture' : 'active'}`}>{u.disabled ? 'off' : 'active'}</span></td>
                <td data-label="" className="act">
                  <span className="row-actions">
                    <button type="button" className="btn sm ghost" disabled={pending} onClick={() => {
                      const pw = prompt(`New temporary password for ${u.username} (8+ characters):`)
                      if (pw) run(() => resetPassword(u.id, pw))
                    }}>Reset password</button>
                    <button type="button" className="btn sm ghost" disabled={pending} onClick={() => run(() => setDisabled(u.id, !u.disabled))}>
                      {u.disabled ? 'Switch on' : 'Switch off'}
                    </button>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </div>
  )
}
