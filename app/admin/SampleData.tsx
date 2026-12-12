'use client'
import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { deleteSampleData } from './actions'

// Admin card: how many sample rows are mixed in, and one button to remove them all.
export default function SampleData({ count }: { count: number }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  return (
    <div className="card" style={{ marginTop: 18 }}>
      <div className="card-head">
        <h2 style={{ margin: 0, fontSize: 16 }}>Sample data</h2>
      </div>
      <p className="cap" style={{ margin: '6px 0 12px' }}>
        {count > 0
          ? `${count} sample rows are mixed in with your real data across all tabs, each with a small grey "Sample" tag. Remove them once your real data is in.`
          : 'No sample rows left — everything in the app is your real data.'}
      </p>
      {count > 0 ? (
        <button
          className="btn danger sm"
          disabled={pending}
          onClick={() => {
            if (!confirm(`Delete all ${count} sample rows? Real rows stay. This can't be undone.`)) return
            start(async () => {
              const r = await deleteSampleData()
              alert(r.message)
              router.refresh()
            })
          }}
        >
          {pending ? 'Removing…' : 'Delete all sample data'}
        </button>
      ) : null}
    </div>
  )
}
