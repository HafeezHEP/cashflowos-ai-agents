import Link from 'next/link'
import { getRecords, rm, todayISO, type Rec } from '@/lib/records'
import { requireTab } from '@/lib/auth'
import { can } from '@/lib/perms'
import { toEditable } from '@/lib/record-fields'
import { monthLabel } from '@/lib/payroll'
import { AddButton, RowActions } from '@/app/_components/RecordEditor'
import ActionButton from '@/app/_components/ActionButton'
import Stat from '@/app/_components/Stat'
import SampleTag from '@/app/_components/SampleTag'
import { payPayroll, runPayroll } from './actions'

export const dynamic = 'force-dynamic'

// Payroll. category='payroll' — one payslip per person per month (meta.month).
// Run payroll → check drafts → Approve & pay (posts salaries + EPF/SOCSO/EIS to Cash Out).
const n = (r: Rec, k: string) => Number(r.meta?.[k] || 0)

export default async function Payroll({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const user = await requireTab('payroll')
  const canEdit = can(user, 'payroll', 'edit')
  const canPay = canEdit && can(user, 'cash-out', 'edit')
  const all = (await getRecords()).filter(r => r.category === 'payroll')
  const thisMonth = todayISO().slice(0, 7)
  const asked = (await searchParams).month
  const month = asked && /^\d{4}-\d{2}$/.test(asked) ? asked : thisMonth
  const months = [...new Set([thisMonth, ...all.map(r => String(r.meta?.month || ''))].filter(Boolean))].sort().reverse()
  const slips = all.filter(r => r.meta?.month === month).sort((a, b) => a.title.localeCompare(b.title))
  const unpaid = slips.filter(r => r.status !== 'paid')
  const sum = (k: string) => slips.reduce((s, r) => s + n(r, k), 0)

  return (
    <>
      <div className="ph-row">
        <h1 className="ph">Payroll</h1>
        {canEdit ? <AddButton tab="payroll" /> : null}
      </div>
      <p className="cap">Run payroll from your Staff list → check each payslip → approve &amp; pay (it lands in Cash Out).</p>

      <div className="chips month-chips">
        {months.map(mo => (
          <Link key={mo} href={`/payroll?month=${mo}`} className={`chip${mo === month ? ' edit' : ''}`}>{monthLabel(mo)}</Link>
        ))}
      </div>

      <div className="grid">
        <Stat label={`Payslips · ${monthLabel(month)}`} value={slips.length} />
        <Stat label="Total gross pay" value={rm(sum('gross'))} />
        <Stat label="Net pay to staff" value={rm(sum('net'))} />
        <Stat label="Cost to company" value={rm(sum('employer_cost'))} />
      </div>

      {canEdit ? (
        <div className="btnrow" style={{ margin: '4px 0 16px', gap: 8, display: 'flex', flexWrap: 'wrap' }}>
          <ActionButton action={runPayroll.bind(null, month)} label={`Run payroll for ${monthLabel(month)}`} ghost showResult
            confirmText={`Make draft payslips for ${monthLabel(month)} from the Staff list?`} />
          {canPay && unpaid.length ? (
            <ActionButton action={payPayroll.bind(null, month)} label={`Approve & pay ${unpaid.length} payslips`} showResult
              confirmText={`Pay ${unpaid.length} payslips for ${monthLabel(month)}? This marks them paid and adds the salaries and EPF/SOCSO/EIS to Cash Out.`} />
          ) : null}
        </div>
      ) : null}

      {slips.length === 0 ? (
        <div className="empty">No payslips for {monthLabel(month)} yet.{canEdit ? ' Press "Run payroll" to make them from your Staff list.' : ''}</div>
      ) : (
        <table className="tbl">
          <thead>
            <tr>
              <th>Staff</th>
              <th>Gross</th>
              <th>EPF / SOCSO / EIS</th>
              <th>Net pay</th>
              <th>Status</th>
              {canEdit ? <th aria-label="Actions" /> : null}
            </tr>
          </thead>
          <tbody>
            {slips.map(r => (
              <tr key={r.id}>
                <td data-label="Staff">{r.title} <SampleTag r={r} /></td>
                <td data-label="Gross" className="nowrap">{rm(n(r, 'gross'))}</td>
                <td data-label="EPF / SOCSO / EIS" className="nowrap">− {rm(n(r, 'epf_ee') + n(r, 'socso_ee') + n(r, 'eis_ee'))}</td>
                <td data-label="Net pay">
                  <details className="payslip">
                    <summary className="nowrap"><b>{rm(r.amount)}</b> · payslip</summary>
                    <dl>
                      <dt>Basic</dt><dd>{rm(n(r, 'basic'))}</dd>
                      <dt>Allowances</dt><dd>{rm(n(r, 'allowance'))}</dd>
                      <dt>EPF (11%)</dt><dd>− {rm(n(r, 'epf_ee'))}</dd>
                      <dt>SOCSO</dt><dd>− {rm(n(r, 'socso_ee'))}</dd>
                      <dt>EIS</dt><dd>− {rm(n(r, 'eis_ee'))}</dd>
                      <dt>Other deductions</dt><dd>− {rm(n(r, 'other_deductions'))}</dd>
                      <dt><b>Net pay</b></dt><dd><b>{rm(r.amount)}</b></dd>
                      <dt className="muted">Employer EPF / SOCSO / EIS</dt><dd className="muted">{rm(n(r, 'epf_er'))} / {rm(n(r, 'socso_er'))} / {rm(n(r, 'eis_er'))}</dd>
                    </dl>
                  </details>
                </td>
                <td data-label="Status"><span className={`pill ${r.status === 'approved' ? 'pending' : r.status}`}>{r.status}</span></td>
                {canEdit ? (
                  <td data-label="" className="act"><RowActions tab="payroll" record={toEditable(r)} /></td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="cap" style={{ marginTop: 14 }}>EPF, SOCSO and EIS are estimates from the standard rates. Confirm with your accountant before paying.</p>
    </>
  )
}
