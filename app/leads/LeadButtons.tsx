'use client'
import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { makeCustomerFromLead, moveLeadStage } from '@/app/_actions/crm'

// The quick buttons on a Pipeline card. The server re-checks rights on every click.

/** ← / → : move a lead one stage back or forward. */
export function MoveButtons({ id, title, prev, next }: { id: number; title: string; prev?: string; next?: string }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const move = (dir: -1 | 1) =>
    start(async () => {
      const r = await moveLeadStage(id, dir)
      if (!r.ok) alert(r.message)
      router.refresh()
    })
  return (
    <span className="crm-move">
      <button
        type="button" className="iconbtn" disabled={pending || !prev} onClick={() => move(-1)}
        title={prev ? `Move back to ${prev}` : undefined} aria-label={`Move ${title} back${prev ? ` to ${prev}` : ''}`}
      >←</button>
      <button
        type="button" className="iconbtn" disabled={pending || !next} onClick={() => move(1)}
        title={next ? `Move on to ${next}` : undefined} aria-label={`Move ${title} on${next ? ` to ${next}` : ''}`}
      >→</button>
    </span>
  )
}

/** "Make customer" on a won lead: creates the customer, then opens their page. */
export function MakeCustomerButton({ id, title }: { id: number; title: string }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  return (
    <button
      type="button" className="btn sm crm-mini" disabled={pending}
      onClick={() => {
        if (!confirm(`Add ${title} to your Customers?`)) return
        start(async () => {
          const r = await makeCustomerFromLead(id)
          if (!r.ok) {
            alert(r.message)
            router.refresh()
          } else if (r.id) router.push(`/customers/${r.id}`)
          else router.refresh()
        })
      }}
    >
      {pending ? 'Working…' : 'Make customer'}
    </button>
  )
}
