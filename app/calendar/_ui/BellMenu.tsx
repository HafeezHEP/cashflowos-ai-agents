'use client'
import { useEffect, useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import Icon from '@/app/_components/Icon'
import { markReminderDone } from '@/app/_actions/calendar'

// The bell's dropdown (the counting is done on the server in ReminderBell.tsx).
export type BellItem = {
  key: string
  kind: 'reminder' | 'appointment'
  id: number
  title: string
  when: string
  late: boolean
  href: string
}

export default function BellMenu({ items, showCalendar }: { items: BellItem[]; showCalendar: boolean }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const router = useRouter()
  const [pending, start] = useTransition()

  // Close on a click outside or on Escape.
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])

  const tick = (id: number) => start(async () => {
    const r = await markReminderDone(id)
    if (!r.ok) alert(r.message)
    router.refresh()
  })

  const n = items.length
  const reminders = items.filter(i => i.kind === 'reminder')
  const appts = items.filter(i => i.kind === 'appointment')

  return (
    <div className="rb" ref={box}>
      <button type="button" className={`rb-btn${n ? ' on' : ''}`} onClick={() => setOpen(o => !o)}
        aria-expanded={open} aria-haspopup="true" aria-label={n ? `${n} reminder${n === 1 ? '' : 's'} and appointments today` : 'Reminders'}>
        <Icon name="bell" size={19} />
        {n ? <span className="rb-count">{n > 99 ? '99+' : n}</span> : null}
      </button>
      {open ? (
        <div className="rb-panel" role="dialog" aria-label="Reminders and today's appointments">
          {n === 0 ? <p className="rb-empty">All clear. Nothing due right now.</p> : null}
          {reminders.length ? <p className="rb-h">Reminders due</p> : null}
          <ul className="rb-list">
            {reminders.map(i => (
              <li key={i.key}>
                <Link href={i.href} onClick={() => setOpen(false)} className="rb-item">
                  <b>{i.title}</b>
                  <span className={i.late ? 'late' : ''}>{i.when}</span>
                </Link>
                <button type="button" className="rb-tick" disabled={pending} title="Mark done" aria-label={`Mark "${i.title}" done`} onClick={() => tick(i.id)}>✓</button>
              </li>
            ))}
          </ul>
          {appts.length ? <p className="rb-h">Today&apos;s appointments</p> : null}
          <ul className="rb-list">
            {appts.map(i => (
              <li key={i.key}>
                <Link href={i.href} onClick={() => setOpen(false)} className="rb-item">
                  <b>{i.title}</b>
                  <span>{i.when}</span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="rb-foot">
            <Link href="/reminders" onClick={() => setOpen(false)}>All reminders</Link>
            {showCalendar ? <Link href="/calendar" onClick={() => setOpen(false)}>Open calendar</Link> : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}
