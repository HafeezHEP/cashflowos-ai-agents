import Link from 'next/link'
import { legereCtx } from '../ctx'
import { pageMeta } from '../meta'
import { BRA_CHART } from '@/lib/legere'
import { SUPPORTS } from '@/lib/legere-attrs'

export const dynamic = 'force-dynamic'
export const generateMetadata = () => pageMeta(t => ({ title: t.help_t, description: t.help_d }))

export default async function LegereHelp() {
  const { t, pre } = await legereCtx()
  const qs = [...t.hq, ...t.faq]
  return (
    <section className="lw-page">
      <div className="lw-wrap lw-help">
        <div className="lw-center">
          <div className="lw-kicker">{t.help_k}</div>
          <h1 className="lw-h2">{t.help_t}</h1>
          <p className="lw-lead">{t.help_d}</p>
        </div>

        <div className="lw-help-sec" id="size">
          <h2 className="lw-h3">{t.hg_t}</h2>
          <ul>{t.hg.map(x => <li key={x}>{x}</li>)}</ul>
          <dl className="lw-help-dl">
            {(['snug', 'regular', 'relaxed'] as const).map(f => <div key={f}><dt>{t.fit_name[f]}</dt><dd>{t.fit[f]}</dd></div>)}
          </dl>
        </div>

        <div className="lw-help-sec" id="bra">
          <h2 className="lw-h3">{t.hb_t}</h2>
          <table className="lw-chart">
            <thead><tr><th />{BRA_CHART.sizes.map(s => <th key={s}>{s}</th>)}</tr></thead>
            <tbody>{BRA_CHART.rows.map((r, i) => <tr key={i}><th>{t.chart_rows[i]}</th>{r.map((v, j) => <td key={j}>{v}</td>)}</tr>)}</tbody>
          </table>
          <p className="lw-small lw-muted">{t.hb_d}</p>
          <h3 className="lw-opt-l">{t.hs_t}</h3>
          <dl className="lw-help-dl">
            {SUPPORTS.map(s => <div key={s}><dt>{t.sup[s]}</dt><dd>{t.sup_d[s]}</dd></div>)}
          </dl>
        </div>

        <div className="lw-help-sec" id="modest">
          <h2 className="lw-h3">{t.hh_t}</h2>
          <ul>{t.hh.map(x => <li key={x}>{x}</li>)}</ul>
          <p><Link href={`${pre}/shop?cv=hijab`} className="lw-link">{t.cover.hijab} →</Link></p>
        </div>

        <div className="lw-help-sec" id="care">
          <h2 className="lw-h3">{t.hc_t}</h2>
          <ul>{t.care.stretch.map(x => <li key={x}>{x}</li>)}</ul>
        </div>

        <div className="lw-help-sec" id="faq">
          <h2 className="lw-h3">{t.hq_t}</h2>
          {qs.map(([q, a]) => (
            <details key={q} className="lw-faq-i">
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
          <p className="lw-small"><Link href={`${pre}/policies`} className="lw-link">{t.policies} →</Link></p>
        </div>
      </div>
    </section>
  )
}
