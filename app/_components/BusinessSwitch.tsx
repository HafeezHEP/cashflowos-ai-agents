'use client'
import { createContext, useContext, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { BUSINESS_KEYS, type BusinessKey, type BusinessView } from '@/lib/business-names'
import { setBusiness } from '@/app/_actions/business'

// The business names + the one being viewed, shared with forms (RecordEditor
// labels the "Business" field with these names and pre-fills new rows with it).
type Ctx = { names: Record<BusinessKey, string>; current: BusinessView }
const BizCtx = createContext<Ctx | null>(null)
export const useBusiness = () => useContext(BizCtx)

export function BusinessProvider({ value, children }: { value: Ctx; children: React.ReactNode }) {
  return <BizCtx.Provider value={value}>{children}</BizCtx.Provider>
}

/** Top-bar switcher: All businesses · Digital Products · Unit Trust · Store. */
export default function BusinessSwitch() {
  const ctx = useBusiness()
  const router = useRouter()
  const [pending, start] = useTransition()
  if (!ctx) return null
  const pick = (v: string) => start(async () => { await setBusiness(v); router.refresh() })
  return (
    <label className={`biz-switch${pending ? ' busy' : ''}${ctx.current !== 'all' ? ' on' : ''}`}>
      <span className="biz-dot" aria-hidden="true" />
      <span className="sr-only">Business</span>
      <select value={ctx.current} onChange={e => pick(e.target.value)} disabled={pending} aria-label="Which business to show">
        <option value="all">All businesses</option>
        {BUSINESS_KEYS.map(k => <option key={k} value={k}>{ctx.names[k]}</option>)}
      </select>
    </label>
  )
}

/** A small coloured tag showing which business a row belongs to. */
export function BizTag({ biz }: { biz?: string | null }) {
  const ctx = useBusiness()
  if (!biz || !ctx || !(BUSINESS_KEYS as readonly string[]).includes(biz)) return null
  return <span className={`biz-tag b-${biz}`}>{ctx.names[biz as BusinessKey]}</span>
}
