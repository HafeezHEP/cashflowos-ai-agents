import { redirect } from 'next/navigation'
import { legereCtx } from '../ctx'

export default async function LegerePrivacy() {
  const { pre } = await legereCtx()
  redirect(`${pre}/policies#privacy`)
}
