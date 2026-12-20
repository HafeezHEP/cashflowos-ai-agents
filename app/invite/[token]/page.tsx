import type { Metadata } from 'next'
import { getCurrentUser, MIN_PASSWORD } from '@/lib/auth'
import { findInvite } from '@/lib/invites'
import InviteForm from './InviteForm'

// The one-time invite link. Reachable without signing in (proxy.ts).
// English with Indonesian underneath, for partners in Indonesia.
export const metadata: Metadata = { title: 'Choose your password', robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const inv = await findInvite(token)
  const me = await getCurrentUser()

  return (
    <div className="login-wrap">
      <div className="login-card">
        <div className="login-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/hep-mark.png" alt="" aria-hidden="true" />
          <div>
            <p className="lb-name">High End Point</p>
            <p className="lb-sub">Business HQ</p>
          </div>
        </div>
        {inv ? (
          <>
            <h1 className="ph" style={{ fontSize: 18 }}>Welcome, {inv.displayName}</h1>
            <p className="cap" style={{ margin: '4px 0 2px' }}>Choose your own password. Nobody else will know it.</p>
            <p className="cap muted" style={{ margin: '0 0 12px' }}>Selamat datang! Buat kata sandi Anda sendiri. Tidak ada orang lain yang tahu.</p>
            <p className="cap" style={{ margin: '0 0 14px' }}>
              Your username · Nama pengguna: <b>{inv.username}</b>
            </p>
            {me && me.id !== inv.userId ? (
              <p className="login-error" style={{ marginBottom: 12 }}>
                You are signed in as {me.displayName} on this browser. Finishing this will sign you out and sign in as {inv.username}.
              </p>
            ) : null}
            <InviteForm token={token} username={inv.username} min={MIN_PASSWORD} />
          </>
        ) : (
          <>
            <h1 className="ph" style={{ fontSize: 18 }}>This link doesn&apos;t work any more</h1>
            <p className="cap" style={{ margin: '4px 0 2px' }}>It has expired or was already used. Ask the person who sent it for a new link.</p>
            <p className="cap muted" style={{ margin: '0 0 14px' }}>Tautan ini sudah kedaluwarsa atau sudah dipakai. Minta tautan baru kepada pengirimnya.</p>
            <a className="btn" href="/login" style={{ width: '100%', textAlign: 'center' }}>Go to sign in · Masuk</a>
          </>
        )}
      </div>
    </div>
  )
}
