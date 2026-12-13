'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { saveWeekNumbers } from '@/app/_actions/social'

export type WeekRow = {
  id: number
  name: string
  platform: string
  color: string
  lastWeek: string // last week's followers, for reference
  followers: string
  posts: string
  reach: string
  engagement: string
}

// "This week's numbers": one line per active account. Saving upserts this week's
// social_stat (Monday, Malaysia time) and updates each account's follower count.
export default function WeekForm({ rows, weekLabel }: { rows: WeekRow[]; weekLabel: string }) {
  const router = useRouter()
  const [vals, setVals] = useState(rows)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [pending, start] = useTransition()

  const set = (i: number, k: 'followers' | 'posts' | 'reach' | 'engagement', v: string) =>
    setVals(prev => prev.map((r, j) => (j === i ? { ...r, [k]: v } : r)))

  const save = () => {
    setMsg(null)
    start(async () => {
      try {
        const r = await saveWeekNumbers(vals.map(({ id, followers, posts, reach, engagement }) => ({ id, followers, posts, reach, engagement })))
        setMsg({ ok: r.ok, text: r.message })
        if (r.ok) router.refresh()
      } catch {
        setMsg({ ok: false, text: 'Something went wrong — refresh and try again.' })
      }
    })
  }

  const input = (i: number, k: 'followers' | 'posts' | 'reach' | 'engagement', label: string, placeholder = '') => (
    <input
      className="login-input soc-num" inputMode="numeric" aria-label={`${label} — ${vals[i].platform} ${vals[i].name}`}
      value={vals[i][k]} placeholder={placeholder} onChange={e => set(i, k, e.target.value)}
    />
  )

  return (
    <div className="card">
      <div className="card-head">
        <h2>This week&apos;s numbers</h2>
        <span className="soc-muted">Week of {weekLabel}</span>
      </div>
      <p className="soc-muted" style={{ margin: '0 0 12px' }}>
        Copy the numbers from each app once a week. Only followers is needed; leave the rest blank if you don&apos;t have them.
        You can also just reply to the Monday Telegram message, e.g. &quot;IG 1250, TikTok 830&quot;.
      </p>
      <table className="tbl soc-week">
        <thead>
          <tr><th>Account</th><th>Followers</th><th>Posts</th><th>Reach</th><th>Engagement</th></tr>
        </thead>
        <tbody>
          {vals.map((r, i) => (
            <tr key={r.id}>
              <td data-label="Account">
                <span className="soc-chip" style={{ background: r.color }}>{r.platform}</span> {r.name}
                <small className="soc-muted" style={{ display: 'block' }}>Last week: {r.lastWeek}</small>
              </td>
              <td data-label="Followers">{input(i, 'followers', 'Followers', r.lastWeek !== '—' ? r.lastWeek.replace(/,/g, '') : '')}</td>
              <td data-label="Posts">{input(i, 'posts', 'Posts this week')}</td>
              <td data-label="Reach">{input(i, 'reach', 'Reach this week')}</td>
              <td data-label="Engagement">{input(i, 'engagement', 'Likes, comments and shares')}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="soc-actions">
        <button type="button" className="btn sm" onClick={save} disabled={pending}>{pending ? 'Saving…' : 'Save this week'}</button>
        {msg ? <span className={msg.ok ? 'soc-ok' : 'soc-err'}>{msg.text}</span> : null}
      </div>
      <p className="soc-muted" style={{ margin: '8px 0 0', fontSize: 12 }}>Engagement = likes + comments + shares for the week. Reach = accounts that saw your posts.</p>
    </div>
  )
}
