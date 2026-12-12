import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth'
import PasswordForm from './PasswordForm'

export const dynamic = 'force-dynamic'

// My account: change your own password. New users land here first (?first=1)
// and can't open anything else until they've picked their own password.
export default async function Account({ searchParams }: { searchParams: Promise<{ first?: string }> }) {
  const user = await getCurrentUser()
  if (!user) redirect('/login')
  const first = user.mustChangePassword || (await searchParams).first === '1'

  return (
    <>
      <h1 className="ph">{first ? 'Choose your own password' : 'My account'}</h1>
      <p className="cap">
        {first
          ? `Welcome, ${user.displayName}. Before you start, replace the temporary password your Admin gave you.`
          : `Signed in as ${user.displayName} (${user.username}).`}
      </p>
      <PasswordForm first={first} />
    </>
  )
}
