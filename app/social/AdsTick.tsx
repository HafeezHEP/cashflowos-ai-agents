'use client'
import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { toggleAdsStep } from '@/app/_actions/social'

// One tickable "Ads readiness" step for one account. Read-only users see a plain tick.
export default function AdsTick({ id, step, label, hint, on, canEdit }: {
  id: number; step: string; label: string; hint: string; on: boolean; canEdit: boolean
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const content = (
    <>
      <span className="box" aria-hidden="true">{on ? '✓' : ''}</span>
      <span><b>{label}</b><small>{hint}</small></span>
    </>
  )
  if (!canEdit) return <div className={`soc-tick${on ? ' on' : ''}`} role="checkbox" aria-checked={on} aria-disabled>{content}</div>
  return (
    <button
      type="button" role="checkbox" aria-checked={on} className={`soc-tick${on ? ' on' : ''}`} disabled={pending}
      onClick={() => start(async () => {
        try {
          const r = await toggleAdsStep(id, step)
          if (!r.ok) alert(r.message)
        } catch {
          alert('Something went wrong — refresh and try again.')
        }
        router.refresh()
      })}
    >
      {content}
    </button>
  )
}
