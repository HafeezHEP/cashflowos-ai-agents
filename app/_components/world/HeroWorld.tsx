'use client'
import { useEffect, useRef, useState } from 'react'

// The 3D banner at the top of the Dashboard. The scene code (three.js) is loaded
// only in the browser, after the page shows, so it never slows the first paint.
// The text overlay (greeting + numbers) is ordinary HTML passed in as children,
// so it reads instantly even before (or without) the 3D world.
export default function HeroWorld({ children }: { children: React.ReactNode }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    // No WebGL (very old phone, or disabled): keep the painted sky background.
    const test = document.createElement('canvas')
    if (!(test.getContext('webgl2') || test.getContext('webgl'))) return

    let stop: (() => void) | undefined
    let cancelled = false
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    import('./scene')
      .then(({ startWorld }) => {
        if (cancelled) return
        stop = startWorld(canvas, { reducedMotion, onReady: () => setReady(true) })
      })
      .catch(err => console.warn('[HEP] 3D world unavailable:', err))
    return () => { cancelled = true; stop?.() }
  }, [])

  return (
    <section className="hero3d" aria-label="Dashboard welcome">
      <canvas ref={canvasRef} className={`hero3d-canvas${ready ? ' on' : ''}`} aria-hidden="true" />
      <div className="hero3d-shade" aria-hidden="true" />
      <div className="hero3d-overlay">{children}</div>
      <span className="hero3d-hint" aria-hidden="true">Drag to look around</span>
    </section>
  )
}
