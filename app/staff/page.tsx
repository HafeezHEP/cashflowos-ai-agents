import { getRecords, m, rm } from '@/lib/records'
import { requireTab } from '@/lib/auth'
import { can } from '@/lib/perms'
import { toEditable } from '@/lib/record-fields'
import { AddButton, RowActions } from '@/app/_components/RecordEditor'
import Empty from '@/app/_components/Empty'
import Stat from '@/app/_components/Stat'
import SampleTag from '@/app/_components/SampleTag'

export const dynamic = 'force-dynamic'

// Staff / HR = your team. category='staff'. Salary lives in `amount` (monthly RM),
// the start date in `due_date`. Hidden from staff by default — Admin grants access.
const ORDER = ['active', 'probation', 'on leave', 'resigned']

export default async function Staff() {
  const user = await requireTab('staff')
  const canEdit = can(user, 'staff', 'edit')
  const rows = (await getRecords()).filter(r => r.category === 'staff')
  rows.sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || a.title.localeCompare(b.title))

  const current = rows.filter(r => r.status !== 'resigned')
  const onLeave = rows.filter(r => r.status === 'on leave').length
  const payroll = current.reduce((s, r) => s + Number(r.amount || 0), 0)

  return (
    <>
      <div className="ph-row">
        <h1 className="ph">Staff / HR</h1>
        {canEdit ? <AddButton tab="staff" /> : null}
      </div>
      <p className="cap">Your team — roles, contacts, start dates, leave and salary.</p>

      <div className="grid">
        <Stat label="Team" value={current.length} />
        <Stat label="On leave now" value={onLeave} />
        <Stat label="Monthly payroll" value={rm(payroll)} />
      </div>

      {rows.length === 0 ? (
        <Empty label="staff" />
      ) : (
        <table className="tbl">
          <thead>
            <tr>
              <th>Name</th>
              <th>Role</th>
              <th>Department</th>
              <th>Phone</th>
              <th>Since</th>
              <th>Leave left</th>
              <th>Salary</th>
              <th>Status</th>
              {canEdit ? <th aria-label="Actions" /> : null}
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.id}>
                <td data-label="Name">{r.title} <SampleTag r={r} /></td>
                <td data-label="Role">{m(r, 'role')}</td>
                <td data-label="Department">{m(r, 'department')}</td>
                <td data-label="Phone">{m(r, 'phone')}</td>
                <td data-label="Since">{r.due_date ?? '—'}</td>
                <td data-label="Leave left">{m(r, 'leave_left')}</td>
                <td data-label="Salary">{rm(r.amount)}</td>
                <td data-label="Status"><span className={`pill ${r.status === 'on leave' ? 'pending' : r.status === 'resigned' ? 'nurture' : r.status}`}>{r.status}</span></td>
                {canEdit ? (
                  <td data-label="" className="act"><RowActions tab="staff" record={toEditable(r)} /></td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  )
}
