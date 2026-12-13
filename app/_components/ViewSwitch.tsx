import Link from 'next/link'

// Two ways to see the Dashboard: the Classic cards and charts, or the 3D World.
export default function ViewSwitch({ current }: { current: 'classic' | 'world' }) {
  return (
    <nav className="view-switch" aria-label="Dashboard view">
      <Link href="/" className={current === 'classic' ? 'on' : ''} aria-current={current === 'classic' ? 'page' : undefined}>Classic</Link>
      <Link href="/world" className={current === 'world' ? 'on' : ''} aria-current={current === 'world' ? 'page' : undefined}>3D World</Link>
    </nav>
  )
}
