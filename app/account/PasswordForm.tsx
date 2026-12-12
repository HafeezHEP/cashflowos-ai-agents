'use client'
import { useState, useTransition } from 'react'
import { changeOwnPassword } from './actions'

export default function PasswordForm({ first }: { first: boolean }) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [pending, start] = useTransition()

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (next !== again) return setMsg({ ok: false, text: "The two new passwords don't match." })
    start(async () => {
      const r = await changeOwnPassword(current, next)
      setMsg({ ok: r.ok, text: r.message })
      if (r.ok) {
        setCurrent(''); setNext(''); setAgain('')
        if (first) window.location.href = '/'
      }
    })
  }

  return (
    <form className="card form-card" onSubmit={submit}>
      <label className="field">
        <span>{first ? 'Temporary password (from your Admin)' : 'Current password'}</span>
        <input className="login-input" type="password" autoComplete="current-password" value={current} onChange={e => setCurrent(e.target.value)} />
      </label>
      <label className="field">
        <span>New password (8+ characters)</span>
        <input className="login-input" type="password" autoComplete="new-password" value={next} onChange={e => setNext(e.target.value)} />
      </label>
      <label className="field">
        <span>New password again</span>
        <input className="login-input" type="password" autoComplete="new-password" value={again} onChange={e => setAgain(e.target.value)} />
      </label>
      {msg ? <p className={msg.ok ? 'form-ok' : 'login-error'}>{msg.text}</p> : null}
      <button className="btn" disabled={pending || !current || !next || !again} style={{ marginTop: 12 }}>
        {pending ? 'Saving…' : 'Save new password'}
      </button>
    </form>
  )
}
