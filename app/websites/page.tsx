import { getRecords, rm, type Rec } from '@/lib/records'
import { requireTab } from '@/lib/auth'
import { can } from '@/lib/perms'
import { toEditable } from '@/lib/record-fields'
import { ago, dailySeries, latestEvents, siteStats, todayMYT, type DayPoint, type SiteStats } from '@/lib/websites'
import { AddButton, RowActions } from '@/app/_components/RecordEditor'
import { BizTag } from '@/app/_components/BusinessSwitch'
import Empty from '@/app/_components/Empty'
import SampleTag from '@/app/_components/SampleTag'
import Stat from '@/app/_components/Stat'
import { CodeBox, KeyButton } from './WebButtons'
import { CURL_SNIPPET, HTML_SNIPPET, INGEST_URL, NODE_SNIPPET } from './snippets'
import './web.css'

export const dynamic = 'force-dynamic'

// Websites & Sales Feed. Each website is a `records` row (category 'website').
// The sites send sales (→ Cash In), enquiries (→ Pipeline) and daily visitors
// (→ 'traffic' rows) to POST /api/ingest with their own key. See docs/website-feed.md.

const KIND_LABEL: Record<string, string> = {
  shop: 'Online shop', unit_trust: 'Unit trust site', course: 'Courses / digital', landing: 'Landing page',
}

/** Only real web addresses become links (never javascript: or the like). */
const safeUrl = (u: unknown) => (typeof u === 'string' && /^https?:\/\/[^\s"<>]+$/i.test(u) ? u : null)

const pct = (n: number) => `${n.toLocaleString('en-MY', { maximumFractionDigits: 1 })}%`
const num = (n: number) => n.toLocaleString('en-MY')

/** Adds up the stats of several sites (conversion worked out again from the totals). */
function total(list: SiteStats[]): SiteStats {
  const t = list.reduce((a, s) => ({ ...a, sales: a.sales + s.sales, salesRM: a.salesRM + s.salesRM, leads: a.leads + s.leads, visitors: a.visitors + s.visitors }),
    { sales: 0, salesRM: 0, leads: 0, visitors: 0, conversion: 0 })
  t.conversion = t.visitors > 0 ? Math.round((t.sales / t.visitors) * 1000) / 10 : 0
  return t
}

/** "13 Dec" from 2026-12-13. */
const short = (day: string) => new Date(day + 'T00:00:00Z').toLocaleDateString('en-MY', { day: 'numeric', month: 'short', timeZone: 'UTC' })

// ── Two small-multiple charts, one measure each (never a dual axis) ──────────
const W = 600
const H = 84
const PAD_T = 8
const PAD_B = 18

/** Visitors per day: a 2px line, with a wide invisible hover strip per day. */
function VisitorsChart({ data }: { data: DayPoint[] }) {
  const max = Math.max(1, ...data.map(d => d.visitors))
  const step = W / data.length
  const x = (i: number) => step * i + step / 2
  const y = (v: number) => PAD_T + (H - PAD_T - PAD_B) * (1 - v / max)
  const path = data.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d.visitors).toFixed(1)}`).join(' ')
  return (
    <figure className="web-chart">
      <figcaption>Visitors a day <span>peak {num(max)}</span></figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Visitors per day for the last ${data.length} days, highest ${num(max)}`}>
        <line x1="0" x2={W} y1={H - PAD_B} y2={H - PAD_B} className="web-axis" />
        <path d={path} className="web-line" />
        {data.map((d, i) => (
          <rect key={d.day} x={step * i} y={0} width={step} height={H - PAD_B} className="web-hit">
            <title>{`${short(d.day)}: ${num(d.visitors)} visitors`}</title>
          </rect>
        ))}
        <text x="0" y={H - 4} className="web-tick">{short(data[0].day)}</text>
        <text x={W} y={H - 4} className="web-tick" textAnchor="end">{short(data[data.length - 1].day)}</text>
      </svg>
    </figure>
  )
}

/** Sales RM per day: thin bars with rounded tops, hover title per day. */
function SalesChart({ data }: { data: DayPoint[] }) {
  const max = Math.max(1, ...data.map(d => d.salesRM))
  const step = W / data.length
  const bw = Math.max(3, Math.min(10, step - 4))
  const base = H - PAD_B
  return (
    <figure className="web-chart">
      <figcaption>Sales a day (RM) <span>best {rm(max === 1 && !data.some(d => d.salesRM) ? 0 : max)}</span></figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Sales in RM per day for the last ${data.length} days`}>
        <line x1="0" x2={W} y1={base} y2={base} className="web-axis" />
        {data.map((d, i) => {
          const h = d.salesRM > 0 ? Math.max(2, (base - PAD_T) * (d.salesRM / max)) : 0
          return (
            <g key={d.day}>
              {h > 0 ? <rect x={step * i + (step - bw) / 2} y={base - h} width={bw} height={h} rx={Math.min(4, bw / 2)} className="web-bar" /> : null}
              <rect x={step * i} y={0} width={step} height={base} className="web-hit">
                <title>{`${short(d.day)}: ${d.salesRM > 0 ? rm(d.salesRM) : 'no sales'}`}</title>
              </rect>
            </g>
          )
        })}
        <text x="0" y={H - 4} className="web-tick">{short(data[0].day)}</text>
        <text x={W} y={H - 4} className="web-tick" textAnchor="end">{short(data[data.length - 1].day)}</text>
      </svg>
    </figure>
  )
}

/** One line in the "Latest activity" list. */
function EventRow({ r }: { r: Rec }) {
  const sale = r.category === 'cash_in'
  const when = new Date(r.created_at).toLocaleString('en-MY', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kuala_Lumpur' })
  return (
    <tr>
      <td data-label="What"><span className={`pill ${sale ? 'paid' : 'new'}`}>{sale ? 'Sale' : 'Enquiry'}</span></td>
      <td data-label="Details">
        {sale ? String(r.meta?.product ?? r.title) : r.title} <SampleTag r={r} />
        <span className="web-sub">{sale ? (r.meta?.customer || r.meta?.email || '') : (r.meta?.interest || r.meta?.email || r.meta?.phone || '')}</span>
      </td>
      <td data-label="Amount">{sale ? rm(r.amount) : '—'}</td>
      <td data-label="When">{when}</td>
    </tr>
  )
}

export default async function Websites() {
  const user = await requireTab('websites')
  const canEdit = can(user, 'websites', 'edit')
  const today = todayMYT()
  const now = Date.now()

  const rows = await getRecords()
  const sites = rows.filter(r => r.category === 'website').sort((a, b) => a.title.localeCompare(b.title))

  const s7 = new Map(sites.map(s => [s.id, siteStats(rows, s.id, 7, today)]))
  const s30 = new Map(sites.map(s => [s.id, siteStats(rows, s.id, 30, today)]))
  const all30 = total([...s30.values()])

  return (
    <>
      <div className="ph-row">
        <h1 className="ph">Websites &amp; Sales Feed</h1>
        {canEdit ? <AddButton tab="websites" /> : null}
      </div>
      <p className="cap">
        Your websites send every sale, enquiry and daily visitor count here by themselves. Each sale pings you on Telegram.
      </p>

      <div className="grid">
        <Stat label="Sales · 30 days" value={num(all30.sales)} />
        <Stat label="Sales RM · 30 days" value={rm(all30.salesRM)} />
        <Stat label="Enquiries · 30 days" value={num(all30.leads)} />
        <Stat label="Visitors · 30 days" value={num(all30.visitors)} />
        <Stat label="Conversion" value={pct(all30.conversion)} />
      </div>

      {sites.length === 0 ? <Empty label="websites" /> : null}

      {sites.map(site => {
        const a = s7.get(site.id)!
        const b = s30.get(site.id)!
        const url = safeUrl(site.meta?.url)
        const paused = (site.status || '').toLowerCase() === 'paused'
        const series = dailySeries(rows, site.id, 30, today)
        const events = latestEvents(rows, site.id, 10)
        return (
          <section className="card web-site" key={site.id}>
            <div className="card-head">
              <h2>
                <span>{site.title} <BizTag biz={site.meta?.business} /> <SampleTag r={site} /></span>
              </h2>
              <div className="btnrow">
                {canEdit ? <RowActions tab="websites" record={toEditable(site)} compact /> : null}
              </div>
            </div>
            <p className="web-meta">
              <span className={`pill ${paused ? 'overdue' : 'active'}`}>{paused ? 'Paused' : 'Active'}</span>
              <span>{KIND_LABEL[String(site.meta?.kind)] ?? 'Website'}</span>
              {url ? <a href={url} target="_blank" rel="noopener noreferrer">{url.replace(/^https?:\/\//, '')}</a> : <span className="web-dim">No web address yet</span>}
              <span>Last data: <b>{ago(site.meta?.last_event_at, now)}</b></span>
            </p>
            <div className="web-keys">
              <div className="web-key">
                <span className="web-key-l">Server key <span className="web-dim">(secret: sales, visitors, enquiries)</span></span>
                {site.meta?.key_hint ? <code>hep_live_…{String(site.meta.key_hint)}</code> : <span className="web-dim">not made yet</span>}
                {canEdit ? <KeyButton id={site.id} title={site.title} hasKey={!!site.meta?.key_hash} kind="server" /> : null}
              </div>
              <div className="web-key">
                <span className="web-key-l">Form key <span className="web-dim">(public: enquiries only)</span></span>
                {site.meta?.form_key_hint ? <code>hep_form_…{String(site.meta.form_key_hint)}</code> : <span className="web-dim">not made yet</span>}
                {canEdit ? <KeyButton id={site.id} title={site.title} hasKey={!!site.meta?.form_key_hash} kind="form" /> : null}
              </div>
            </div>
            {paused ? <p className="web-warn">Paused: this website&apos;s data is being refused. Edit it and set Status to Active to accept data again.</p> : null}

            <table className="tbl web-stats">
              <thead>
                <tr><th>Period</th><th>Sales</th><th>Sales RM</th><th>Enquiries</th><th>Visitors</th><th>Conversion</th></tr>
              </thead>
              <tbody>
                {([['Last 7 days', a], ['Last 30 days', b]] as const).map(([label, s]) => (
                  <tr key={label}>
                    <td data-label="Period"><b>{label}</b></td>
                    <td data-label="Sales">{num(s.sales)}</td>
                    <td data-label="Sales RM">{rm(s.salesRM)}</td>
                    <td data-label="Enquiries">{num(s.leads)}</td>
                    <td data-label="Visitors">{num(s.visitors)}</td>
                    <td data-label="Conversion">{pct(s.conversion)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="web-charts">
              <VisitorsChart data={series} />
              <SalesChart data={series} />
            </div>

            <h3 className="web-h3">Latest activity</h3>
            {events.length === 0 ? (
              <p className="web-dim">No sales or enquiries from this website yet.</p>
            ) : (
              <table className="tbl web-events">
                <thead><tr><th>What</th><th>Details</th><th>Amount</th><th>When</th></tr></thead>
                <tbody>{events.map(r => <EventRow key={r.id} r={r} />)}</tbody>
              </table>
            )}
          </section>
        )
      })}

      <details className="card web-connect">
        <summary><b>How to connect your website</b> <span className="web-dim">(for whoever builds the site)</span></summary>
        <ol className="web-steps">
          <li>Add the website above. Each website has two keys, each shown only once when made:
            the secret <b>server key</b> (<code>hep_live_…</code>) for the website&apos;s server, which can send everything, and the
            public <b>form key</b> (<code>hep_form_…</code>) for enquiry forms inside web pages, which can only send enquiries.</li>
          <li>The website sends data to <code>{INGEST_URL}</code> with the header <code>Authorization: Bearer &lt;key&gt;</code>.</li>
          <li><b>Sales and visitors are sent from the website&apos;s server</b> with the server key, after payment is confirmed. Never put the server key in a web page.</li>
          <li>Three kinds of data: <code>sale</code> (lands in Cash In and pings you on Telegram), <code>lead</code> (lands in the Pipeline as New) and <code>visitors</code> (one number a day).</li>
          <li>To stop a website sending data, edit it and set Status to <b>Paused</b>. To cut off a leaked key, press its <b>Replace</b> button.</li>
        </ol>
        <CodeBox label="Test it (curl)" code={CURL_SNIPPET} />
        <CodeBox label="From the website's server (Node.js)" code={NODE_SNIPPET} />
        <CodeBox label="Enquiry form for a web page (HTML)" code={HTML_SNIPPET} />
        <p className="cap">Full details for a developer: <code>docs/website-feed.md</code> in the project.</p>
      </details>
    </>
  )
}
