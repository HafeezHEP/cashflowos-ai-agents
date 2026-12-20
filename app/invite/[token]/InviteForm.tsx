'use client'
import { useState, useTransition } from 'react'
import { acceptInvite } from './actions'

export default function InviteForm({ token, username, min }: { token: string; username: string; min: number }) {
  const [pw, setPw] = useState('')
  const [again, setAgain] = useState('')
  const [err, setErr] = useState('')
  const [pending, start] = useTransition()

  return (
    <form
      onSubmit={e => {
        e.preventDefault()
        setErr('')
        start(async () => {
          const r = await acceptInvite(token, pw, again)
          if (r.ok) window.location.href = '/'
          else setErr(r.message)
        })
      }}
    >
      {/* Lets the phone's password manager save the username with the new password. */}
      <input type="text" name="username" autoComplete="username" value={username} readOnly hidden />
      <label className="field">
        <span>New password · Kata sandi baru (min. {min})</span>
        <input className="login-input" type="password" autoComplete="new-password" value={pw} onChange={e => setPw(e.target.value)} autoFocus />
      </label>
      <label className="field">
        <span>Type it again · Ketik ulang</span>
        <input className="login-input" type="password" autoComplete="new-password" value={again} onChange={e => setAgain(e.target.value)} />
      </label>
      {err ? <p className="login-error">{err}</p> : null}
      <button className="btn" type="submit" disabled={pending || pw.length < min || !again} style={{ width: '100%', marginTop: 14 }}>
        {pending ? 'Saving… · Menyimpan…' : 'Save and sign in · Simpan dan masuk'}
      </button>
    </form>
  )
}
