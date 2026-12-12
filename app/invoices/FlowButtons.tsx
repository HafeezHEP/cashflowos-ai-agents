'use client'
import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { quoteToInvoice, recordPayment } from './actions'

// The two "move it along" buttons: Quote → Invoice, and Invoice → Paid (adds to Cash In).
export function ToInvoiceButton({ id, number }: { id: number; number: string }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  return (
    <button
      className="btn sm ghost"
      disabled={pending}
      onClick={() => {
        if (!confirm(`Customer accepted ${number}? This makes an invoice from it.`)) return
        start(async () => {
          const r = await quoteToInvoice(id)
          alert(r.message)
          router.refresh()
        })
      }}
    >
      {pending ? 'Working…' : 'Make invoice'}
    </button>
  )
}

export function PaidButton({ id, number, amount }: { id: number; number: string; amount: string }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  return (
    <button
      className="btn sm"
      disabled={pending}
      onClick={() => {
        if (!confirm(`Mark ${number} (${amount}) as paid and add it to Cash In?`)) return
        start(async () => {
          const r = await recordPayment(id)
          if (!r.ok) alert(r.message)
          router.refresh()
        })
      }}
    >
      {pending ? 'Working…' : 'Mark paid'}
    </button>
  )
}
