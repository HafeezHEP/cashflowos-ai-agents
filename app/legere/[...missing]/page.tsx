import { notFound } from 'next/navigation'

export const metadata = { title: '404' }

// Any address that isn't a page: show Légère's own not-found page, not the dashboard's.
export default function LegereMissing() {
  notFound()
}
