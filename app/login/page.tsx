'use client'
import { useState } from 'react'

// The sign-in screen: username + password. This page is reachable without a
// session (see proxy.ts). On success the server sets the session cookie.
const REASONS: Record<string, string> = {
  bad_credentials: "That username and password don't match. Try again.",
  locked: 'Too many wrong tries. This account is locked for 15 minutes — or ask an Admin to reset your password.',
  disabled: 'This account has been switched off. Ask an Admin to turn it back on.',
  not_configured: "The database isn't connected yet, so nobody can sign in.",
}

export default function Login() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      })
      const body = await res.json().catch(() => ({}))
      if (res.ok && body.ok) {
        window.location.href = body.mustChange ? '/account?first=1' : '/'
        return
      }
      setError(REASONS[body.reason] ?? REASONS.bad_credentials)
    } catch {
      setError('Something went wrong reaching the server. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login-wrap">
      <form className="login-card" onSubmit={submit}>
        <div className="login-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/hep-mark.png" alt="" aria-hidden="true" />
          <div>
            <p className="lb-name">High End Point</p>
            <p className="lb-sub">Business HQ</p>
          </div>
        </div>
        <h1 className="ph" style={{ fontSize: 18 }}>Sign in</h1>
        <p className="cap" style={{ margin: '4px 0 16px' }}>Use the username and password your Admin gave you.</p>
        <label className="field">
          <span>Username</span>
          <input
            className="login-input"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            value={username}
            onChange={e => setUsername(e.target.value)}
            autoFocus
          />
        </label>
        <label className="field">
          <span>Password</span>
          <input
            className="login-input"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={e => setPassword(e.target.value)}
          />
        </label>
        {error ? <p className="login-error">{error}</p> : null}
        <button className="btn" type="submit" disabled={busy || !username || !password} style={{ width: '100%', marginTop: 14 }}>
          {busy ? 'Checking…' : 'Sign in'}
        </button>
      </form>
    </div>
  )
}
