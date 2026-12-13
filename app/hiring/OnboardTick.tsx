'use client'
import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { toggleOnboarding } from '@/app/_actions/hr'

// One tickable onboarding item. Tapping it flips it on the server, then refreshes.
export default function OnboardTick({ id, item, label, done, canEdit }: { id: number; item: string; label: string; done: boolean; canEdit: boolean }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  return (
    <button
      type="button"
      className={`hr-tick${done ? ' on' : ''}`}
      disabled={pending || !canEdit}
      aria-pressed={done}
      onClick={() => start(async () => {
        const r = await toggleOnboarding(id, item)
        if (!r.ok) alert(r.message)
        router.refresh()
      })}
    >
      <span className="box" aria-hidden="true">{done ? '✓' : ''}</span>
      {label}
    </button>
  )
}
