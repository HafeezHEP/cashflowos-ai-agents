import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth'

export const dynamic = 'force-dynamic'

export default async function NoAccess() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')
  return (
    <>
      <h1 className="ph">No tabs yet</h1>
      <p className="cap">Your account works, but an Admin hasn&apos;t given you access to any tabs yet. Ask them to tick the tabs you need.</p>
    </>
  )
}
