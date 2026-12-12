'use client'
import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Icon from '@/app/_components/Icon'
import { removeVaultFile } from './actions'

export default function RemoveFile({ id }: { id: number }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  return (
    <button
      className="iconbtn danger"
      disabled={pending}
      title="Remove this file"
      aria-label="Remove this file"
      onClick={() => {
        if (!confirm("Remove this file from the Vault? This can't be undone. (Any linked Cash Out entry stays.)")) return
        start(async () => {
          const r = await removeVaultFile(id)
          if (!r.ok) alert(r.message)
          router.refresh()
        })
      }}
    >
      <Icon name="trash" size={15} />
    </button>
  )
}
