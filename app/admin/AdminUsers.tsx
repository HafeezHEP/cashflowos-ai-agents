'use client'
import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Icon from '@/app/_components/Icon'
import Modal from '@/app/_components/Modal'
import type { Level, TabDef } from '@/lib/perms'
import { createUser, makeInviteLink, resetPassword, setDisabled, updateUser } from './actions'

type U = {
  id: number
  username: string
  displayName: string
  isAdmin: boolean
  perms: Record<string, Level>
  disabled: boolean
  mustChangePassword: boolean
  lastLoginAt: string | null
  createdAt: string
}

// A readable temporary password, e.g. "Kite-4827-Plum".
function suggestPassword(): string {
  const words = ['Kite', 'Plum', 'Lime', 'Gold', 'Ruby', 'Teak', 'Jade', 'Mint', 'Sage', 'Onyx', 'Iris', 'Opal']
  const r = (n: number) => crypto.getRandomValues(new Uint32Array(1))[0] % n
  return `${words[r(words.length)]}-${1000 + r(9000)}-${words[r(words.length)]}`
}

const when = (s: string | null) => (s ? new Date(s).toLocaleString('en-MY', { dateStyle: 'medium', timeStyle: 'short' }) : 'Never')

export default function AdminUsers({ users, tabs, meId, invited = [] }: { users: U[]; tabs: TabDef[]; meId: number; invited?: number[] }) {
  const router = useRouter()
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState<U | 'new' | null>(null)
  const [resetting, setResetting] = useState<U | null>(null)
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null)
  const [link, setLink] = useState<{ path: string; name: string } | null>(null)
  const [pending, start] = useTransition()

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase()
    return s ? users.filter(u => u.username.includes(s) || u.displayName.toLowerCase().includes(s)) : users
  }, [q, users])

  const done = (r: { ok: boolean; message: string; link?: string }, close?: () => void, name?: string) => {
    setToast({ ok: r.ok, text: r.message })
    if (r.ok && r.link) setLink({ path: r.link, name: name ?? '' })
    if (r.ok) {
      close?.()
      router.refresh()
    }
  }

  const accessSummary = (u: U) => {
    if (u.isAdmin) return <span className="chip gold">Everything</span>
    const list = tabs.filter(t => u.perms[t.key] === 'view' || u.perms[t.key] === 'edit')
    if (!list.length) return <span className="muted">No tabs</span>
    return (
      <span className="chips">
        {list.map(t => (
          <span key={t.key} className={`chip ${u.perms[t.key] === 'edit' ? 'edit' : ''}`} title={u.perms[t.key] === 'edit' ? 'Can edit' : 'Can view'}>
            {t.label}{u.perms[t.key] === 'edit' ? ' ✎' : ''}
          </span>
        ))}
      </span>
    )
  }

  return (
    <div className="card">
      <div className="card-head">
        <h2>Users <button className="btn sm" onClick={() => setEditing('new')}><Icon name="plus" size={14} /> Add user</button></h2>
        <label className="search">
          <Icon name="search" size={15} />
          <input placeholder="Search users…" value={q} onChange={e => setQ(e.target.value)} />
        </label>
      </div>

      {toast ? <p className={toast.ok ? 'toast ok' : 'toast bad'} onClick={() => setToast(null)}>{toast.text}</p> : null}

      <table className="tbl flat">
        <thead>
          <tr>
            <th>Name</th>
            <th>Role</th>
            <th>Can open (✎ = can edit)</th>
            <th>Last sign-in</th>
            <th>Status</th>
            <th aria-label="Actions" />
          </tr>
        </thead>
        <tbody>
          {shown.map(u => (
            <tr key={u.id} className={u.disabled ? 'off' : ''}>
              <td data-label="Name">
                <span className="who">
                  <span className="um-avatar" aria-hidden="true">{u.displayName.slice(0, 1).toUpperCase()}</span>
                  <span>
                    <b>{u.displayName}</b>
                    <br />
                    <span className="muted">@{u.username}{u.id === meId ? ' · you' : ''}</span>
                  </span>
                </span>
              </td>
              <td data-label="Role">{u.isAdmin ? <span className="chip gold">Admin</span> : 'Staff'}</td>
              <td data-label="Can open">{accessSummary(u)}</td>
              <td data-label="Last sign-in">{when(u.lastLoginAt)}</td>
              <td data-label="Status">
                {u.disabled ? (
                  <span className="pill rejected">Switched off</span>
                ) : u.mustChangePassword && invited.includes(u.id) ? (
                  <span className="pill pending">Invite not used yet</span>
                ) : u.mustChangePassword ? (
                  <span className="pill pending">Needs new password</span>
                ) : (
                  <span className="pill paid">Active</span>
                )}
              </td>
              <td data-label="Actions">
                <span className="row-actions">
                  <button className="btn ghost sm" onClick={() => setEditing(u)}><Icon name="edit" size={14} /> Edit</button>
                  <button className="btn ghost sm" onClick={() => setResetting(u)}>Reset password</button>
                  {!u.disabled ? (
                    <button
                      className="btn ghost sm"
                      disabled={pending}
                      title="A one-time link where they choose their own password"
                      onClick={() => start(async () => done(await makeInviteLink(u.id), undefined, u.displayName))}
                    >
                      Invite link
                    </button>
                  ) : null}
                  {u.id !== meId ? (
                    <button
                      className={`btn sm ${u.disabled ? 'ghost' : 'danger'}`}
                      disabled={pending}
                      onClick={() => {
                        if (!u.disabled && !confirm(`Switch off ${u.displayName}? They will be signed out and can't sign in until you switch them back on.`)) return
                        start(async () => done(await setDisabled(u.id, !u.disabled)))
                      }}
                    >
                      {u.disabled ? 'Switch on' : 'Switch off'}
                    </button>
                  ) : null}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {editing ? (
        <UserForm
          user={editing === 'new' ? null : editing}
          tabs={tabs}
          onClose={() => setEditing(null)}
          onDone={done}
        />
      ) : null}
      {link ? <InviteLink path={link.path} name={link.name} onClose={() => setLink(null)} /> : null}
      {resetting ? <ResetForm user={resetting} onClose={() => setResetting(null)} onDone={done} /> : null}
    </div>
  )
}

function UserForm({
  user, tabs, onClose, onDone,
}: {
  user: U | null
  tabs: TabDef[]
  onClose: () => void
  onDone: (r: { ok: boolean; message: string; link?: string }, close?: () => void, name?: string) => void
}) {
  const [invite, setInvite] = useState(true)
  const [username, setUsername] = useState(user?.username ?? '')
  const [displayName, setDisplayName] = useState(user?.displayName ?? '')
  const [password, setPassword] = useState(user ? '' : suggestPassword())
  const [isAdmin, setIsAdmin] = useState(user?.isAdmin ?? false)
  const [perms, setPerms] = useState<Record<string, Level>>(user?.perms ?? { dashboard: 'view' })
  const [err, setErr] = useState('')
  const [pending, start] = useTransition()

  const setLevel = (key: string, l: Level) => setPerms(p => ({ ...p, [key]: l }))
  const setAll = (l: Level) => setPerms(Object.fromEntries(tabs.map(t => [t.key, l === 'edit' && !t.editable ? 'view' : l])))

  const save = (e: React.FormEvent) => {
    e.preventDefault()
    setErr('')
    start(async () => {
      const r = user
        ? await updateUser(user.id, { displayName, isAdmin, perms })
        : await createUser({ username, displayName, password, isAdmin, perms, invite })
      if (!r.ok) setErr(r.message)
      onDone(r, r.ok ? onClose : undefined, displayName || username)
    })
  }

  return (
    <Modal title={user ? `Edit ${user.displayName}` : 'Add user'} onClose={onClose}>
      <form onSubmit={save} className="form-grid">
        <label className="field">
          <span>Full name</span>
          <input className="login-input" value={displayName} onChange={e => setDisplayName(e.target.value)} placeholder="e.g. Aina binti Ahmad" />
        </label>
        <label className="field">
          <span>Username {user ? '(cannot be changed)' : ''}</span>
          <input
            className="login-input"
            value={username}
            onChange={e => setUsername(e.target.value.toLowerCase().replace(/\s/g, ''))}
            disabled={!!user}
            autoCapitalize="none"
            placeholder="e.g. aina"
          />
        </label>
        {!user ? (
          <div className="field">
            <span>How they get in</span>
            <label className="check">
              <input type="radio" name="how" checked={invite} onChange={() => setInvite(true)} />
              <span><b>Invite link</b> — you send them a link; they choose their own password. Works once, for 7 days.</span>
            </label>
            <label className="check">
              <input type="radio" name="how" checked={!invite} onChange={() => setInvite(false)} />
              <span><b>Temporary password</b> — you tell them a password; they change it at first sign-in.</span>
            </label>
          </div>
        ) : null}
        {!user && !invite ? (
          <label className="field">
            <span>Temporary password (they change it at first sign-in)</span>
            <span className="inline">
              <input className="login-input" value={password} onChange={e => setPassword(e.target.value)} />
              <button type="button" className="btn ghost sm" onClick={() => setPassword(suggestPassword())}>New</button>
            </span>
          </label>
        ) : null}

        <label className="check">
          <input type="checkbox" checked={isAdmin} onChange={e => setIsAdmin(e.target.checked)} />
          <span><b>Admin</b> — sees and edits everything, manages users, and approves money actions.</span>
        </label>

        {!isAdmin ? (
          <div className="perm-box">
            <div className="perm-head">
              <span>Tab access</span>
              <span className="perm-all">
                Set all:
                <button type="button" className="linkbtn" onClick={() => setAll('none')}>None</button>
                <button type="button" className="linkbtn" onClick={() => setAll('view')}>View</button>
                <button type="button" className="linkbtn" onClick={() => setAll('edit')}>Edit</button>
                <button type="button" className="linkbtn" onClick={() => setPerms({ legere: 'edit' })} title="Only the Légère Wear tab, with edit">Légère Wear only</button>
              </span>
            </div>
            {tabs.map(t => {
              const cur: Level = perms[t.key] === 'edit' ? 'edit' : perms[t.key] === 'view' ? 'view' : 'none'
              const opts: Level[] = t.editable ? ['none', 'view', 'edit'] : ['none', 'view']
              return (
                <div className="perm-row" key={t.key}>
                  <span className="perm-tab"><Icon name={t.icon} size={15} /> {t.label}</span>
                  <span className="seg" role="radiogroup" aria-label={`${t.label} access`}>
                    {opts.map(o => (
                      <button
                        type="button"
                        key={o}
                        role="radio"
                        aria-checked={cur === o}
                        className={cur === o ? `on ${o}` : ''}
                        onClick={() => setLevel(t.key, o)}
                      >
                        {o === 'none' ? 'No access' : o === 'view' ? 'View' : 'Edit'}
                      </button>
                    ))}
                  </span>
                </div>
              )
            })}
            <p className="muted small">Approvals: staff can only look. Only Admins can press Approve / Reject.</p>
          </div>
        ) : null}

        {err ? <p className="login-error">{err}</p> : null}
        <div className="btnrow end">
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn" disabled={pending || (!user && (!username || (!invite && !password)))}>{pending ? 'Saving…' : user ? 'Save' : invite ? 'Create and make link' : 'Create user'}</button>
        </div>
      </form>
    </Modal>
  )
}

function ResetForm({
  user, onClose, onDone,
}: {
  user: U
  onClose: () => void
  onDone: (r: { ok: boolean; message: string }, close?: () => void) => void
}) {
  const [password, setPassword] = useState(suggestPassword())
  const [err, setErr] = useState('')
  const [pending, start] = useTransition()
  return (
    <Modal title={`Reset password for ${user.displayName}`} onClose={onClose}>
      <form
        className="form-grid"
        onSubmit={e => {
          e.preventDefault()
          start(async () => {
            const r = await resetPassword(user.id, password)
            if (!r.ok) setErr(r.message)
            onDone(r, r.ok ? onClose : undefined)
          })
        }}
      >
        <p className="muted">Give them this temporary password. They&apos;ll be signed out everywhere and must pick their own at next sign-in.</p>
        <label className="field">
          <span>Temporary password</span>
          <span className="inline">
            <input className="login-input" value={password} onChange={e => setPassword(e.target.value)} />
            <button type="button" className="btn ghost sm" onClick={() => setPassword(suggestPassword())}>New</button>
          </span>
        </label>
        {err ? <p className="login-error">{err}</p> : null}
        <div className="btnrow end">
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn" disabled={pending}>{pending ? 'Saving…' : 'Reset password'}</button>
        </div>
      </form>
    </Modal>
  )
}

// The finished invite link, with a ready-made message (English + Indonesian) to send.
function InviteLink({ path, name, onClose }: { path: string; name: string; onClose: () => void }) {
  const url = typeof window !== 'undefined' ? window.location.origin + path : path
  const first = (name || '').split(' ')[0] || 'there'
  const message =
    `Hi ${first}! Here is your link to the High End Point dashboard. Open it and choose your own password (it works once, within 7 days):\n${url}\n\n` +
    `Halo ${first}! Ini tautan untuk dashboard High End Point. Buka dan buat kata sandi Anda sendiri (hanya sekali pakai, berlaku 7 hari):\n${url}`
  const [copied, setCopied] = useState('')
  const copy = async (text: string, what: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(what) } catch { setCopied('') }
  }
  return (
    <Modal title={name ? `Invite link for ${name}` : 'Invite link'} onClose={onClose}>
      <div className="form-grid">
        <p className="muted">Send this to them yourself (WhatsApp is easiest). It works once, for 7 days. If it gets lost, press <b>Invite link</b> again for a new one — the old link stops working.</p>
        <label className="field">
          <span>Link</span>
          <span className="inline">
            <input className="login-input" value={url} readOnly onFocus={e => e.currentTarget.select()} />
            <button type="button" className="btn ghost sm" onClick={() => copy(url, 'link')}>{copied === 'link' ? 'Copied ✓' : 'Copy'}</button>
          </span>
        </label>
        <label className="field">
          <span>Message to send</span>
          <textarea className="login-input" rows={7} value={message} readOnly onFocus={e => e.currentTarget.select()} />
        </label>
        <div className="btnrow end">
          <button type="button" className="btn ghost" onClick={() => copy(message, 'msg')}>{copied === 'msg' ? 'Message copied ✓' : 'Copy message'}</button>
          <a className="btn" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">Open WhatsApp</a>
        </div>
      </div>
    </Modal>
  )
}
