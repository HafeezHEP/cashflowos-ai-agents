'use client'
import { useState } from 'react'

// Two small, dependency-free SVG charts for the Dashboard.
//  • CashLine  — one series (Cash In per month): thin 2px line, soft area, crosshair tooltip.
//  • SpendDonut — Cash Out by category: fixed-order categorical hues, 2px gaps, legend with
//    RM + % (the legend doubles as the table view, so identity is never colour-alone).

const rmFmt = (n: number) => 'RM' + Math.round(n).toLocaleString('en-MY')

export type MonthPoint = { label: string; value: number }

export function CashLine({ points }: { points: MonthPoint[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 560, H = 220, L = 52, R = 14, T = 14, B = 30
  const max = Math.max(1, ...points.map(p => p.value))
  const nice = niceMax(max)
  const x = (i: number) => L + (points.length <= 1 ? 0 : (i * (W - L - R)) / (points.length - 1))
  const y = (v: number) => T + (H - T - B) * (1 - v / nice)
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.value)}`).join(' ')
  const area = `${line} L${x(points.length - 1)},${y(0)} L${x(0)},${y(0)} Z`
  const ticks = [0, nice / 2, nice]
  const total = points.reduce((s, p) => s + p.value, 0)

  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Cash in per month, last ${points.length} months, total ${rmFmt(total)}`}
        onMouseLeave={() => setHover(null)}>
        {ticks.map(t => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="grid-line" />
            <text x={L - 8} y={y(t) + 4} textAnchor="end" className="axis-text">{t >= 1000 ? `${Math.round(t / 1000)}k` : Math.round(t)}</text>
          </g>
        ))}
        {points.map((p, i) => (
          <text key={p.label} x={x(i)} y={H - 8} textAnchor="middle" className="axis-text">{p.label}</text>
        ))}
        <path d={area} className="line-area" />
        <path d={line} className="line-path" />
        {hover !== null ? (
          <>
            <line x1={x(hover)} x2={x(hover)} y1={T} y2={y(0)} className="crosshair" />
            <circle cx={x(hover)} cy={y(points[hover].value)} r={5} className="line-dot" />
          </>
        ) : null}
        {/* invisible hit columns, wider than the mark */}
        {points.map((p, i) => {
          const w = (W - L - R) / Math.max(1, points.length - 1)
          return <rect key={i} x={x(i) - w / 2} y={T} width={w} height={H - T - B} fill="transparent" onMouseEnter={() => setHover(i)} onTouchStart={() => setHover(i)} />
        })}
      </svg>
      {hover !== null ? (
        <div className="tip" style={{ left: `${(x(hover) / W) * 100}%` }}>
          <b>{points[hover].label}</b>
          <span>{rmFmt(points[hover].value)}</span>
        </div>
      ) : null}
    </div>
  )
}

function niceMax(v: number) {
  const p = Math.pow(10, Math.floor(Math.log10(v)))
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p
  return 10 * p
}

const DONUT_COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#6a4ce2']
const OTHER = '#9a9a9a'

export type Slice = { label: string; value: number }

export function SpendDonut({ slices }: { slices: Slice[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const sorted = [...slices].filter(s => s.value > 0).sort((a, b) => b.value - a.value)
  const top = sorted.slice(0, 5)
  const rest = sorted.slice(5).reduce((s, x) => s + x.value, 0)
  const data = rest > 0 ? [...top, { label: 'Other', value: rest }] : top
  const total = data.reduce((s, d) => s + d.value, 0)
  const colorOf = (i: number) => (data[i].label === 'Other' ? OTHER : DONUT_COLORS[i])

  const R = 70, r = 46, C = 80
  let a0 = -Math.PI / 2
  const arcs = data.map((d, i) => {
    const frac = total ? d.value / total : 0
    const a1 = a0 + frac * Math.PI * 2
    const path = arcPath(C, C, R, r, a0, a1, data.length > 1)
    a0 = a1
    return { path, i }
  })
  const focus = hover !== null ? data[hover] : null

  if (!total) return <p className="muted">No spending recorded yet.</p>
  return (
    <div className="donut-wrap">
      <svg viewBox="0 0 160 160" className="donut" role="img" aria-label={`Cash out by category, total ${rmFmt(total)}`}>
        {arcs.map(a => (
          <path key={a.i} d={a.path} fill={colorOf(a.i)} stroke="#fff" strokeWidth={2}
            opacity={hover === null || hover === a.i ? 1 : 0.35}
            onMouseEnter={() => setHover(a.i)} onMouseLeave={() => setHover(null)} />
        ))}
        <text x={C} y={C - 4} textAnchor="middle" className="donut-v">{focus ? rmFmt(focus.value) : rmFmt(total)}</text>
        <text x={C} y={C + 13} textAnchor="middle" className="donut-l">{focus ? focus.label : 'total out'}</text>
      </svg>
      <ul className="legend">
        {data.map((d, i) => (
          <li key={d.label} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} className={hover === i ? 'on' : ''}>
            <span className="sw" style={{ background: colorOf(i) }} />
            <span className="lg-l">{d.label}</span>
            <span className="lg-v">{rmFmt(d.value)}</span>
            <span className="lg-p">{Math.round((d.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function arcPath(cx: number, cy: number, R: number, r: number, a0: number, a1: number, multi: boolean) {
  if (!multi) {
    // full ring
    return `M${cx + R},${cy} A${R},${R} 0 1 1 ${cx - R},${cy} A${R},${R} 0 1 1 ${cx + R},${cy} M${cx + r},${cy} A${r},${r} 0 1 0 ${cx - r},${cy} A${r},${r} 0 1 0 ${cx + r},${cy} Z`
  }
  const large = a1 - a0 > Math.PI ? 1 : 0
  const p = (rad: number, a: number) => `${cx + rad * Math.cos(a)},${cy + rad * Math.sin(a)}`
  return `M${p(R, a0)} A${R},${R} 0 ${large} 1 ${p(R, a1)} L${p(r, a1)} A${r},${r} 0 ${large} 0 ${p(r, a0)} Z`
}
