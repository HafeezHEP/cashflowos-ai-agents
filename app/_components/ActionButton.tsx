'use client'
import { useTransition } from 'react'
import { useRouter } from 'next/navigation'

// A button that runs one server action after a confirm, then refreshes the page.
// The server re-checks the user's rights on every action.
export default function ActionButton({
  action, label, confirmText, ghost, showResult,
}: {
  action: () => Promise<{ ok: boolean; message: string }>
  label: string
  confirmText: string
  ghost?: boolean
  showResult?: boolean
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  return (
    <button
      type="button"
      className={`btn sm${ghost ? ' ghost' : ''}`}
      disabled={pending}
      onClick={() => {
        if (!confirm(confirmText)) return
        start(async () => {
          const r = await action()
          if (!r.ok || showResult) alert(r.message)
          router.refresh()
        })
      }}
    >
      {pending ? 'Working…' : label}
    </button>
  )
}
