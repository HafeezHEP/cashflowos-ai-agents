'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'

/** A thin bar at the very top that shows one short message at a time, changing every 5 seconds. */
export function AnnounceBar({ items, pre, label }: { items: { t: string; href: string }[]; pre: string; label: string }) {
  const [i, setI] = useState(0)
  useEffect(() => {
    if (items.length < 2) return
    const id = setInterval(() => setI(n => (n + 1) % items.length), 5000)
    return () => clearInterval(id)
  }, [items.length])
  const it = items[i]
  const href = it.href.startsWith('#') ? `${pre || '/'}${it.href}` : `${pre}${it.href}`
  return (
    <div className="lw-ann" role="region" aria-label={label} aria-live="polite">
      <Link key={i} href={href} className="lw-ann-t">{it.t}</Link>
    </div>
  )
}

/** The round WhatsApp button, bottom right. */
export function WhatsAppFab({ wa, label }: { wa: string; label: string }) {
  return (
    <a className="lw-wa" href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" aria-label={label} title={label}>
      <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
        <path fill="#fff" d="M16 3C9 3 3.3 8.7 3.3 15.7c0 2.5.7 4.8 2 6.8L3 29l6.7-2.2c1.9 1 4.1 1.6 6.3 1.6 7 0 12.7-5.7 12.7-12.7S23 3 16 3zm0 23.1c-2 0-4-.6-5.7-1.6l-.4-.2-4 1.3 1.3-3.9-.3-.4c-1.1-1.7-1.7-3.7-1.7-5.7C5.2 9.8 10 5 16 5s10.8 4.8 10.8 10.7S21.9 26.1 16 26.1zm5.9-8c-.3-.2-1.9-.9-2.2-1-.3-.1-.5-.2-.7.2-.2.3-.8 1-1 1.2-.2.2-.4.2-.7.1-.3-.2-1.4-.5-2.6-1.6-1-.9-1.6-1.9-1.8-2.3-.2-.3 0-.5.1-.7l.5-.6c.2-.2.2-.3.3-.6.1-.2 0-.4 0-.6l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4-.3.3-1.2 1.1-1.2 2.8 0 1.6 1.2 3.2 1.4 3.4.2.2 2.3 3.6 5.7 5 .8.3 1.4.5 1.9.7.8.3 1.5.2 2.1.1.6-.1 1.9-.8 2.2-1.5.3-.7.3-1.4.2-1.5-.1-.2-.3-.3-.6-.4z" />
      </svg>
    </a>
  )
}
