'use client'
import { useTransition } from 'react'
import { useRouter } from 'next/navigation'

type Result = { ok: boolean; message: string }

// A small button that runs one HR server action (optionally after a confirm),
// shows the result if asked, then refreshes the page. The server re-checks rights.
export default function HrAct({
  action, label, confirmText, kind = 'ghost', size = 'sm', showResult, busy = 'Working…', className = '',
}: {
  action: () => Promise<Result>
  label: React.ReactNode
  confirmText?: string
  kind?: 'ghost' | 'primary' | 'danger'
  size?: 'sm' | 'md'
  showResult?: boolean
  busy?: string
  className?: string
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const cls = `btn${size === 'sm' ? ' sm' : ''}${kind === 'ghost' ? ' ghost' : kind === 'danger' ? ' danger' : ''} ${className}`.trim()
  return (
    <button
      type="button"
      className={cls}
      disabled={pending}
      onClick={() => {
        if (confirmText && !confirm(confirmText)) return
        start(async () => {
          try {
            const r = await action()
            if (!r.ok || showResult) alert(r.message)
          } catch {
            alert('Something went wrong — refresh and try again.')
          }
          router.refresh()
        })
      }}
    >
      {pending ? busy : label}
    </button>
  )
}
