import { getRecords, type Rec } from '@/lib/records'
import { requireTab } from '@/lib/auth'
import { can } from '@/lib/perms'
import { toEditable } from '@/lib/record-fields'
import { addDays, dayLabel } from '@/lib/calendar'
import {
  ADS_GROUPS, SOCIAL_PLATFORMS, adsTicks, fmtNum, followerSeries, growthOf, lastMondays, platformColor, thisWeekMonday,
} from '@/lib/social'
import Stat from '@/app/_components/Stat'
import SampleTag from '@/app/_components/SampleTag'
import { AddButton, RowActions } from '@/app/_components/RecordEditor'
import { BizTag } from '@/app/_components/BusinessSwitch'
import FollowerChart from './FollowerChart'
import WeekForm, { type WeekRow } from './WeekForm'
import AdsTick from './AdsTick'
import './social.css'

export const dynamic = 'force-dynamic'

// Social Accounts hub. category 'social' = one account (handle/page), category
// 'social_stat' = its numbers for one week (Monday, MYT). Both follow the business
// switcher. No live API link yet: numbers come from the weekly form or Telegram.

const STATUS_ORDER: Record<string, number> = { active: 0, planned: 1, paused: 2 }

/** A link is only shown if it is a real web address. */
const safeUrl = (u: unknown) => {
  const s = String(u ?? '').trim()
  return /^https?:\/\/[^\s"'<>]+$/i.test(s) ? s : null
}

function Delta({ d, label }: { d: { n: number; pct: number | null } | null; label: string }) {
  if (!d) return <span className="soc-delta flat">{label}: —</span>
  const cls = d.n > 0 ? 'up' : d.n < 0 ? 'down' : 'flat'
  const sign = d.n > 0 ? '+' : d.n < 0 ? '−' : ''
  return (
    <span className={`soc-delta ${cls}`}>
      {label}: {d.n > 0 ? '▲' : d.n < 0 ? '▼' : ''} {sign}{Math.abs(d.n).toLocaleString('en-MY')}
      {d.pct !== null ? ` (${sign}${Math.abs(d.pct)}%)` : ''}
    </span>
  )
}

export default async function SocialPage() {
  const user = await requireTab('social')
  const canEdit = can(user, 'social', 'edit')
  const all = await getRecords()
  const accounts = all.filter(r => r.category === 'social')
    .sort((a, b) => (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9) || a.title.localeCompare(b.title))
  const stats = all.filter(r => r.category === 'social_stat')
  const week = thisWeekMonday()
  const weeks = lastMondays(12, week)

  const info = new Map(accounts.map(a => {
    const series = followerSeries(a.id, stats)
    return [a.id, { series, g: growthOf(a, series) }]
  }))
  const active = accounts.filter(a => a.status === 'active')
  const totalFollowers = active.reduce((s, a) => s + (info.get(a.id)!.g.now ?? 0), 0)
  const weekGrowth = active.reduce((s, a) => s + (info.get(a.id)!.g.vsWeek?.n ?? 0), 0)
  const goalsHit = accounts.filter(a => Number(a.meta?.goal) > 0 && (info.get(a.id)!.g.now ?? 0) >= Number(a.meta.goal)).length
  const doneThisWeek = active.filter(a => info.get(a.id)!.series.has(week)).length

  // Group the cards by platform (known platforms first, in a fixed order).
  const platforms = [...SOCIAL_PLATFORMS as readonly string[], ...new Set(accounts.map(a => String(a.meta?.platform ?? 'Other')))]
    .filter((p, i, arr) => arr.indexOf(p) === i)
    .filter(p => accounts.some(a => String(a.meta?.platform ?? 'Other') === p))

  // Rows for "This week's numbers".
  const weekRows: WeekRow[] = active.map(a => {
    const s = stats.find(x => Number(x.meta?.social_id) === a.id && x.due_date === week)
    const prev = info.get(a.id)!.series.get(addDays(week, -7))
    const v = (k: string) => (s?.meta?.[k] === null || s?.meta?.[k] === undefined ? '' : String(s.meta[k]))
    return {
      id: a.id, name: a.title, platform: String(a.meta?.platform ?? ''), color: platformColor(a.meta?.platform),
      lastWeek: fmtNum(prev ?? (s ? null : a.meta?.followers)),
      followers: v('followers'), posts: v('posts'), reach: v('reach'), engagement: v('engagement'),
    }
  })

  const card = (a: Rec) => {
    const { series, g } = info.get(a.id)!
    const goal = Number(a.meta?.goal)
    const pct = goal > 0 && g.now !== null ? Math.min(100, Math.round((g.now / goal) * 100)) : null
    const url = safeUrl(a.meta?.url)
    const color = platformColor(a.meta?.platform)
    return (
      <article key={a.id} className="soc-card" style={{ borderTopColor: color }}>
        <header className="soc-card-head">
          <div>
            <h3>{a.title} <SampleTag r={a} /></h3>
            <div className="soc-tags">
              <span className="soc-chip" style={{ background: color }}>{String(a.meta?.platform ?? 'Other')}</span>
              <BizTag biz={a.meta?.business} />
              <span className={`pill ${a.status === 'active' ? 'active' : a.status === 'planned' ? 'pending' : 'nurture'}`}>{a.status}</span>
            </div>
          </div>
          {canEdit ? <RowActions tab="social" record={toEditable(a)} compact /> : null}
        </header>

        <div className="soc-big">
          <span className="soc-n">{fmtNum(g.now)}</span> <span className="soc-muted">followers</span>
          {g.latestWeek ? <small className="soc-muted"> · week of {dayLabel(g.latestWeek)}</small> : null}
        </div>
        <div className="soc-deltas">
          <Delta d={g.vsWeek} label="1 week" />
          <Delta d={g.vs4} label="4 weeks" />
        </div>

        {pct !== null ? (
          <div className="soc-goal">
            <div className="soc-goal-row"><span>Goal {goal.toLocaleString('en-MY')}</span><b>{pct}%</b></div>
            <div className="soc-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progress to follower goal">
              <span style={{ width: `${pct}%`, background: color }} />
            </div>
          </div>
        ) : <p className="soc-muted soc-small">No follower goal set.</p>}

        <FollowerChart weeks={weeks} series={Object.fromEntries(series)} color={color} name={a.title} />

        <footer className="soc-card-foot">
          {url ? <a href={url} target="_blank" rel="noopener noreferrer" className="btn sm ghost">Open profile ↗</a> : <span className="soc-muted soc-small">No profile link yet.</span>}
          {a.meta?.ads_account ? <span className="soc-muted soc-small">{String(a.meta.ads_account)}</span> : null}
        </footer>
        {a.notes ? <p className="soc-muted soc-small soc-notes">{a.notes}</p> : null}
      </article>
    )
  }

  return (
    <>
      <div className="ph-row">
        <h1 className="ph">Social Accounts</h1>
        {canEdit ? <AddButton tab="social" /> : null}
      </div>
      <p className="cap">Every social account in one place: followers, growth and goals. Numbers are typed in once a week for now — a live link to the platforms comes when ads start.</p>

      <div className="grid">
        <Stat label="Followers (active accounts)" value={fmtNum(totalFollowers)} />
        <Stat label="Growth last week" value={`${weekGrowth > 0 ? '+' : ''}${weekGrowth.toLocaleString('en-MY')}`} />
        <Stat label="This week's numbers in" value={`${doneThisWeek} of ${active.length}`} yes={active.length > 0 && doneThisWeek < active.length} />
        <Stat label="Goals reached" value={goalsHit} />
      </div>

      {accounts.length === 0 ? (
        <div className="empty">No social accounts yet.{canEdit ? ' Use “Add social account” to add your first one.' : ''}</div>
      ) : (
        // One grid, ordered by platform (each card already shows its platform chip and colour).
        <div className="soc-cards">
          {platforms.flatMap(p => accounts.filter(a => String(a.meta?.platform ?? 'Other') === p)).map(card)}
        </div>
      )}

      {canEdit && weekRows.length ? <WeekForm rows={weekRows} weekLabel={dayLabel(week)} /> : null}

      <h2 className="soc-section">Ads readiness</h2>
      <p className="soc-muted" style={{ margin: '-4px 0 12px' }}>
        What each ad platform needs before you can run ads. Tick each step when it&apos;s done — nothing here connects to the platforms yet.
      </p>
      <div className="soc-ads">
        {ADS_GROUPS.map(g => {
          const mine = accounts.filter(a => g.platforms.includes(String(a.meta?.platform)))
          return (
            <div key={g.key} className="card soc-ads-card">
              <div className="card-head"><h2>{g.name}</h2></div>
              {mine.length === 0 ? (
                <>
                  <ul className="soc-steps">{g.steps.map(s => <li key={s.key}><b>{s.label}</b> — {s.hint}</li>)}</ul>
                  <p className="soc-muted soc-small">Add a {g.platforms.join(' or ')} account to track these steps.</p>
                </>
              ) : mine.map(a => {
                const ticks = adsTicks(a)
                return (
                  <div key={a.id} className="soc-ads-acc">
                    <p className="soc-ads-name">
                      <span className="soc-chip" style={{ background: platformColor(a.meta?.platform) }}>{String(a.meta?.platform)}</span>
                      {a.title} <BizTag biz={a.meta?.business} />
                      <span className="soc-muted soc-small">{ticks.length} of {g.steps.length} done</span>
                    </p>
                    <div className="soc-check">
                      {g.steps.map(s => (
                        <AdsTick key={s.key} id={a.id} step={s.key} label={s.label} hint={s.hint} on={ticks.includes(s.key)} canEdit={canEdit} />
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>
    </>
  )
}
