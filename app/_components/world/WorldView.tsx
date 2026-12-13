'use client'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import type { District, DistrictKey, WorldShape } from '@/lib/world-data'
import type { CityHandle } from './cityWorld'
import ViewSwitch from '../ViewSwitch'
import './world2.css'

// The 3D World dashboard. The scene (three.js) loads in the browser after the page
// shows; all words and numbers are ordinary HTML on top, so they read instantly and
// still work as plain cards if a device has no 3D support.
// Islands, labels, dock buttons and fallback cards all follow the order of `districts`
// (menu order: Dashboard, CRM, Marketing, ERP, HR, Finance, Robot — see lib/world-data.ts).
export default function WorldView({ districts, shape, hello, date }: {
  districts: District[]
  shape: WorldShape
  hello: string
  date: string
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const labelRefs = useRef<Partial<Record<DistrictKey, HTMLButtonElement | null>>>({})
  const city = useRef<CityHandle | null>(null)
  const [ready, setReady] = useState(false)
  const [no3d, setNo3d] = useState(false)
  const [focus, setFocus] = useState<DistrictKey | null>(null)

  const dockRef = useRef<HTMLElement>(null)
  const go = (k: DistrictKey | null) => { setFocus(k); city.current?.focus(k) }

  // On phones the dock scrolls sideways: keep the chosen island's button in view.
  useEffect(() => {
    const on = dockRef.current?.querySelector<HTMLElement>('.wd-btn.on')
    on?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' })
  }, [focus])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const test = document.createElement('canvas')
    if (!(test.getContext('webgl2') || test.getContext('webgl'))) { setNo3d(true); return }
    let cancelled = false
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    import('./cityWorld')
      .then(({ startCity }) => {
        if (cancelled) return
        city.current = startCity(canvas, {
          reducedMotion, shape, labels: labelRefs.current,
          onPick: (k) => { setFocus(k); city.current?.focus(k) },
          onReady: () => setReady(true),
        })
      })
      .catch((err) => { console.warn('[HEP] 3D world unavailable:', err); setNo3d(true) })
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setFocus(null); city.current?.focus(null) } }
    window.addEventListener('keydown', onKey)
    return () => { cancelled = true; window.removeEventListener('keydown', onKey); city.current?.stop(); city.current = null }
    // The scene is built once per page load; numbers come from the server render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const current = districts.find((d) => d.key === (focus ?? 'dashboard'))!

  if (no3d) {
    return (
      <section className="world world-flat">
        <header className="world-top"><div><p className="world-date">{date}</p><h1 className="world-hello">{hello}</h1></div><ViewSwitch current="world" /></header>
        <p className="world-note">This device can&apos;t show the 3D world, so here are the same numbers as cards.</p>
        <div className="world-cards">{districts.map((d) => <Panel key={d.key} d={d} />)}</div>
      </section>
    )
  }

  return (
    <section className="world" aria-label="3D World dashboard">
      <canvas ref={canvasRef} className={`world-canvas${ready ? ' on' : ''}`} aria-hidden="true" />

      <div className="world-labels">
        {districts.map((d) => (
          <button
            key={d.key}
            ref={(el) => { labelRefs.current[d.key] = el }}
            type="button"
            className={`world-tag t-${d.key}${focus === d.key ? ' on' : ''}${d.locked ? ' locked' : ''}`}
            onClick={() => go(focus === d.key ? null : d.key)}
            aria-label={`${d.name}${d.headline ? `: ${d.headline.label} ${d.headline.value}` : ''}`}
          >
            <span className="wt-name">{d.locked ? '🔒 ' : ''}{d.name}{d.alerts > 0 && <b className="wt-alert">{d.alerts}</b>}</span>
            {d.headline && <span className="wt-val">{d.headline.value}</span>}
          </button>
        ))}
      </div>

      <header className="world-top">
        <div>
          <p className="world-date">{date}</p>
          <h1 className="world-hello">{hello}</h1>
        </div>
        <ViewSwitch current="world" />
      </header>

      <aside className="world-panel" aria-live="polite">
        <Panel d={current} onBack={focus ? () => go(null) : undefined} />
      </aside>

      <nav ref={dockRef} className="world-dock" aria-label="Fly to">
        {districts.map((d) => (
          <button key={d.key} type="button" className={`wd-btn t-${d.key}${(focus ?? 'dashboard') === d.key ? ' on' : ''}`} onClick={() => go(d.key === 'dashboard' ? null : d.key)}>
            <i aria-hidden="true" />{d.name}
            {d.alerts > 0 && <b className="wt-alert">{d.alerts}</b>}
          </button>
        ))}
      </nav>
      <span className="world-hint" aria-hidden="true">Drag to turn · scroll or pinch to zoom · tap an island</span>
    </section>
  )
}

function Panel({ d, onBack }: { d: District; onBack?: () => void }) {
  // On phones the panel starts compact (headline + links); "More" shows every figure.
  const [full, setFull] = useState(false)
  return (
    <div className={`wp t-${d.key}${full ? ' full' : ''}`}>
      <div className="wp-head">
        <div>
          <p className="wp-kicker">{d.key === 'dashboard' ? 'Overview' : 'District'}</p>
          <h2>{d.name}</h2>
          <p className="wp-tag">{d.tagline}</p>
        </div>
        {onBack && <button type="button" className="wp-back" onClick={onBack} aria-label="Back to the whole world">✕</button>}
      </div>
      {d.locked ? (
        <p className="wp-locked">🔒 You don&apos;t have access to these tabs. Ask your admin if you need them.</p>
      ) : (
        <>
          {d.headline && (
            <div className={`wp-hero ${d.headline.tone ?? ''}`}><small>{d.headline.label}</small>{d.headline.value}</div>
          )}
          {d.stats.length > 0 && (
            <button type="button" className="wp-more" onClick={() => setFull(!full)} aria-expanded={full}>
              {full ? 'Less ▴' : `More (${d.stats.length}) ▾`}
            </button>
          )}
          <dl className="wp-stats">
            {d.stats.map((s) => (
              <div key={s.label} className={s.tone ?? ''}><dt>{s.label}</dt><dd>{s.value}</dd></div>
            ))}
          </dl>
          {d.links.length > 0 && (
            <div className="wp-links">
              {d.links.map((l) => <Link key={l.href} href={l.href}>{l.label} →</Link>)}
            </div>
          )}
        </>
      )}
    </div>
  )
}
