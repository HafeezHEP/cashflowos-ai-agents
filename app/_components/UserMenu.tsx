'use client'
import Link from 'next/link'
import Icon from './Icon'

// Top-right corner: who is signed in, My account, and Sign out.
export default function UserMenu({ name, isAdmin }: { name: string; isAdmin: boolean }) {
  async function signOut() {
    await fetch('/api/logout', { method: 'POST' }).catch(() => {})
    window.location.href = '/login'
  }
  return (
    <div className="usermenu">
      <Link href="/account" className="um-who" title="My account">
        <span className="um-avatar" aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>
        <span className="um-name">{name}</span>
        {isAdmin ? <span className="um-role">Admin</span> : null}
      </Link>
      <button type="button" className="um-out" onClick={signOut} title="Sign out">
        <Icon name="logout" />
        <span>Sign out</span>
      </button>
    </div>
  )
}
