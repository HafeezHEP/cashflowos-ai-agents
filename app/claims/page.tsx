import Link from 'next/link'
import { getRecords, rm, type Rec } from '@/lib/records'
import { requireTab } from '@/lib/auth'
import { can } from '@/lib/perms'
import { CLAIM_STATUSES, dayLabel, nowMYT, pillFor } from '@/lib/hr'
import { receiptUrls } from '@/app/hr/data'
import { decideClaim, deleteClaim } from '@/app/_actions/hr'
import Stat from '@/app/_components/Stat'
import SampleTag from '@/app/_components/SampleTag'
import { BizTag } from '@/app/_components/BusinessSwitch'
import HrAct from '@/app/hr/HrAct'
import '../hr/hr.css'

export const dynamic = 'force-dynamic'

// Expense claims. category='claim': title = what, amount, due_date = receipt date,
// meta.claim_type, meta.staff_name, meta.username, meta.business (optional),
// meta.receipt_path (private storage), status pending | approved | paid | rejected.
// Approve → a pending "Staff claim" row in Cash Out; Mark paid → that row is paid.

export default async function Claims({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const user = await requireTab('claims')
  const canEdit = can(user, 'claims', 'edit')
  // Claims are company-wide; read them all, whatever business is picked in the switcher.
  const claims = (await getRecords({ allBusinesses: true }))
    .filter(r => r.category === 'claim')
    .sort((a, b) => (b.due_date ?? '').localeCompare(a.due_date ?? '') || b.id - a.id)
  const urls = await receiptUrls(claims)
  const month = nowMYT().date.slice(0, 7)

  const pending = claims.filter(c => c.status === 'pending')
  const toPay = claims.filter(c => c.status === 'approved')
  const paidThisMonth = claims.filter(c => c.status === 'paid' && String(c.meta?.paid_on ?? c.due_date ?? '').startsWith(month))
  const sum = (rows: Rec[]) => rows.reduce((s, r) => s + Number(r.amount || 0), 0)

  const asked = (await searchParams).status ?? ''
  const fStatus = (CLAIM_STATUSES as readonly string[]).includes(asked) ? asked : ''
  const history = fStatus ? claims.filter(c => c.status === fStatus) : claims

  const who = (c: Rec) => c.meta?.staff_name || c.meta?.username || '—'
  const receipt = (c: Rec) =>
    urls[c.id] ? <a className="hr-receipt" href={urls[c.id]} target="_blank" rel="noopener noreferrer">📎 View receipt</a>
      : c.meta?.receipt_path ? <span className="hr-muted">Receipt link unavailable</span> : <span className="hr-muted">No receipt</span>

  const card = (c: Rec, actions: React.ReactNode) => (
    <div className="hr-card" key={c.id}>
      <h3>{who(c)} <span className="pill pending">{c.meta?.claim_type ?? 'Other'}</span> <BizTag biz={c.meta?.business} /> <SampleTag r={c} /></h3>
      <p className="hr-amt">{rm(c.amount)}</p>
      <p><b>{c.title}</b> · {dayLabel(c.due_date)}</p>
      {c.notes ? <p>“{c.notes}”</p> : null}
      <p>{receipt(c)}</p>
      {canEdit ? <div className="btnrow">{actions}</div> : null}
    </div>
  )

  return (
    <>
      <div className="ph-row">
        <h1 className="ph">Claims</h1>
      </div>
      <p className="cap">Money your team spent for the business. Staff submit claims (with a receipt photo) from <Link href="/me">My HR</Link>. Approving one adds it to <Link href="/cash-out">Cash Out</Link> as pending; marking it paid marks that entry paid.</p>

      <div className="grid">
        <Stat label="Waiting for you" value={`${pending.length} · ${rm(sum(pending))}`} yes={pending.length > 0} />
        <Stat label="Approved, to pay" value={rm(sum(toPay))} />
        <Stat label="Paid this month" value={rm(sum(paidThisMonth))} />
      </div>

      <h2 className="hr-section">Waiting for you</h2>
      {pending.length === 0 ? <p className="hr-none" style={{ marginBottom: 18 }}>No claims waiting. 🎉</p> : (
        <div className="hr-cards">
          {pending.map(c => card(c, <>
            <HrAct kind="primary" action={decideClaim.bind(null, c.id, 'approved')} label="✅ Approve" />
            <HrAct action={decideClaim.bind(null, c.id, 'rejected')} label="❌ Reject" confirmText={`Reject ${who(c)}'s claim for ${rm(c.amount)}?`} />
          </>))}
        </div>
      )}

      {toPay.length ? (
        <>
          <h2 className="hr-section">Approved — to pay back</h2>
          <div className="hr-cards">
            {toPay.map(c => card(c, <>
              <HrAct kind="primary" action={decideClaim.bind(null, c.id, 'paid')} label="💸 Mark paid" confirmText={`Mark ${rm(c.amount)} to ${who(c)} as paid?`} />
              <HrAct action={decideClaim.bind(null, c.id, 'rejected')} label="Reject" confirmText="Reject this approved claim? Its pending Cash Out entry is removed." />
            </>))}
          </div>
        </>
      ) : null}

      <h2 className="hr-section">All claims</h2>
      <div className="hr-filters">
        <Link href="/claims" className={`chip${!fStatus ? ' edit' : ''}`}>All</Link>
        {CLAIM_STATUSES.map(s => <Link key={s} href={`/claims?status=${s}`} className={`chip${fStatus === s ? ' edit' : ''}`}>{s}</Link>)}
      </div>
      {history.length === 0 ? (
        <div className="empty">No claims {fStatus ? `marked ${fStatus}` : 'yet'}.</div>
      ) : (
        <table className="tbl">
          <thead>
            <tr><th>Who</th><th>What</th><th>Type</th><th>Date</th><th>Amount</th><th>Receipt</th><th>Status</th>{canEdit ? <th aria-label="Actions" /> : null}</tr>
          </thead>
          <tbody>
            {history.map(c => (
              <tr key={c.id}>
                <td data-label="Who">{who(c)} <SampleTag r={c} /></td>
                <td data-label="What">{c.title} <BizTag biz={c.meta?.business} /></td>
                <td data-label="Type">{c.meta?.claim_type ?? '—'}</td>
                <td data-label="Date">{dayLabel(c.due_date)}</td>
                <td data-label="Amount">{rm(c.amount)}</td>
                <td data-label="Receipt">{receipt(c)}</td>
                <td data-label="Status"><span className={`pill ${pillFor(c.status)}`}>{c.status}</span></td>
                {canEdit ? (
                  <td data-label="" className="act">
                    <HrAct kind="ghost" action={deleteClaim.bind(null, c.id)} label="Delete"
                      confirmText="Delete this claim and its receipt? A pending Cash Out entry for it is removed too; a paid one stays." />
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  )
}
