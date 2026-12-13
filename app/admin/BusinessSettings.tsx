'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { renameBusinesses, setHiddenTabs } from '@/app/_actions/business'
import type { TabDef } from '@/lib/perms'

// Admin cards: rename the three businesses, and switch menu modules on or off.
export function BusinessNames({ names }: { names: Record<string, string> }) {
  const router = useRouter()
  const [vals, setVals] = useState(names)
  const [msg, setMsg] = useState('')
  const [pending, start] = useTransition()
  const keys = Object.keys(names)
  return (
    <div className="card" style={{ marginTop: 18 }}>
      <div className="card-head"><h2 style={{ margin: 0, fontSize: 16 }}>Businesses</h2></div>
      <p className="cap" style={{ margin: '6px 0 12px' }}>
        The names in the business switcher at the top. Every lead, customer, sale and appointment can belong to one of them.
      </p>
      <form
        className="form-grid three"
        onSubmit={e => {
          e.preventDefault()
          setMsg('')
          start(async () => {
            const r = await renameBusinesses(vals)
            setMsg(r.message)
            if (r.ok) router.refresh()
          })
        }}
      >
        {keys.map(k => (
          <label key={k} className="field">
            <span>{k === 'digital' ? 'Business 1' : k === 'unit_trust' ? 'Business 2' : 'Business 3'}</span>
            <input className="login-input" value={vals[k]} maxLength={40} onChange={e => setVals(v => ({ ...v, [k]: e.target.value }))} />
          </label>
        ))}
        <div className="btnrow wide">
          <button className="btn sm" disabled={pending}>{pending ? 'Saving…' : 'Save names'}</button>
          {msg ? <span className="cap">{msg}</span> : null}
        </div>
      </form>
    </div>
  )
}

export function Modules({ tabs, hidden }: { tabs: TabDef[]; hidden: string[] }) {
  const router = useRouter()
  const [off, setOff] = useState<string[]>(hidden)
  const [pending, start] = useTransition()
  const toggle = (key: string) => {
    const next = off.includes(key) ? off.filter(k => k !== key) : [...off, key]
    setOff(next)
    start(async () => {
      const r = await setHiddenTabs(next)
      if (!r.ok) { alert(r.message); setOff(off) }
      router.refresh()
    })
  }
  const groups = [...new Set(tabs.map(t => t.group))]
  return (
    <div className="card" style={{ marginTop: 18 }}>
      <div className="card-head"><h2 style={{ margin: 0, fontSize: 16 }}>Modules</h2></div>
      <p className="cap" style={{ margin: '6px 0 12px' }}>
        Switch tabs on or off for everyone. Hiding a tab only takes it off the menu: nothing is deleted, and you can switch it back on anytime.
      </p>
      <div className="mod-grid">
        {groups.map(g => (
          <div key={g} className="mod-group">
            <p className="mod-g">{g}</p>
            {tabs.filter(t => t.group === g && t.key !== 'dashboard').map(t => (
              <label key={t.key} className="mod-row">
                <input type="checkbox" checked={!off.includes(t.key)} disabled={pending} onChange={() => toggle(t.key)} />
                <span>{t.label}</span>
              </label>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
