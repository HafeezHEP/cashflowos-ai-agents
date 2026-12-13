// A small inline SVG line chart of followers over the last 12 weeks for ONE account.
// Server-rendered, no library. Chart rules: one 2px line in the platform colour, a
// faint grid, one y-scale only, the latest value labelled at the line's end in ink,
// and a hover title on every point (with a larger invisible hit area). Weeks with no
// number are a gap in the line, never invented.

const W = 300, H = 96
const PAD = { l: 34, r: 46, t: 10, b: 18 }

const short = (n: number) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M` : n >= 10_000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n)
const dLabel = (iso: string) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-MY', { day: 'numeric', month: 'short', timeZone: 'UTC' })

export default function FollowerChart({ weeks, series, color, name }: {
  weeks: string[]               // Mondays, oldest first
  series: Record<string, number> // Monday → followers
  color: string
  name: string
}) {
  const pts = weeks.map((w, i) => ({ w, i, v: series[w] })).filter(p => Number.isFinite(p.v)) as { w: string; i: number; v: number }[]
  if (pts.length < 2) {
    return <p className="soc-muted soc-nochart">The chart appears after two weeks of numbers.</p>
  }

  // y-scale: a little headroom around the data, never below zero.
  const vals = pts.map(p => p.v)
  let lo = Math.min(...vals), hi = Math.max(...vals)
  if (hi === lo) { hi += 1; lo = Math.max(0, lo - 1) }
  const span = hi - lo
  lo = Math.max(0, lo - span * 0.1); hi = hi + span * 0.1
  const x = (i: number) => PAD.l + (i / Math.max(1, weeks.length - 1)) * (W - PAD.l - PAD.r)
  const y = (v: number) => PAD.t + (1 - (v - lo) / (hi - lo)) * (H - PAD.t - PAD.b)

  // Break the line where a week is missing.
  const segs: string[] = []
  let cur = ''
  pts.forEach((p, k) => {
    const joined = k > 0 && pts[k - 1].i === p.i - 1
    cur += `${joined ? 'L' : (cur ? ' M' : 'M')}${x(p.i).toFixed(1)},${y(p.v).toFixed(1)}`
  })
  segs.push(cur)

  const last = pts[pts.length - 1]
  const grid = [lo, (lo + hi) / 2, hi]

  return (
    <svg className="soc-chart" viewBox={`0 0 ${W} ${H}`} role="img"
      aria-label={`${name}: followers over the last ${weeks.length} weeks, from ${pts[0].v.toLocaleString('en-MY')} to ${last.v.toLocaleString('en-MY')}`}>
      {grid.map((g, k) => (
        <g key={k}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(g)} y2={y(g)} stroke="currentColor" strokeOpacity={0.1} strokeWidth={1} />
          <text x={PAD.l - 6} y={y(g) + 3} textAnchor="end" className="soc-axis">{short(Math.round(g))}</text>
        </g>
      ))}
      <text x={PAD.l} y={H - 4} className="soc-axis">{dLabel(weeks[0])}</text>
      <text x={W - PAD.r} y={H - 4} textAnchor="end" className="soc-axis">{dLabel(weeks[weeks.length - 1])}</text>
      <path d={segs.join(' ')} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      {pts.map(p => (
        <g key={p.w}>
          <circle cx={x(p.i)} cy={y(p.v)} r={p === last ? 4 : 2.5} fill={color} stroke="#fff" strokeWidth={p === last ? 2 : 1} />
          {/* bigger invisible hit area so the hover title is easy to reach */}
          <circle cx={x(p.i)} cy={y(p.v)} r={9} fill="transparent">
            <title>{`Week of ${dLabel(p.w)}: ${p.v.toLocaleString('en-MY')} followers`}</title>
          </circle>
        </g>
      ))}
      <text x={x(last.i) + 8} y={y(last.v) + 4} className="soc-end">{short(last.v)}</text>
    </svg>
  )
}
