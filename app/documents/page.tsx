import Link from 'next/link'
import { getRecords, m, todayISO } from '@/lib/records'
import { requireTab } from '@/lib/auth'
import { can } from '@/lib/perms'
import { toEditable } from '@/lib/record-fields'
import { AddButton, RowActions } from '@/app/_components/RecordEditor'
import Empty from '@/app/_components/Empty'
import Stat from '@/app/_components/Stat'
import SampleTag from '@/app/_components/SampleTag'

export const dynamic = 'force-dynamic'

// Documents = the business's important papers. category='doc'. `due_date` is the
// expiry / renewal date, so anything expiring within 60 days is flagged.
const daysTo = (d: string, today: string) => Math.round((Date.parse(d) - Date.parse(today)) / 86_400_000)

export default async function Documents() {
  const user = await requireTab('documents')
  const canEdit = can(user, 'documents', 'edit')
  const today = todayISO()
  const rows = (await getRecords()).filter(r => r.category === 'doc')
  rows.sort((a, b) => (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999'))

  const expired = rows.filter(r => r.due_date && daysTo(r.due_date, today) < 0).length
  const soon = rows.filter(r => r.due_date && daysTo(r.due_date, today) >= 0 && daysTo(r.due_date, today) <= 60).length

  return (
    <>
      <div className="ph-row">
        <h1 className="ph">Documents</h1>
        {canEdit ? <AddButton tab="documents" /> : null}
      </div>
      <p className="cap">
        Licences, contracts, insurance and other papers — with renewal dates flagged.
        {can(user, 'vault', 'view') ? <> Scans and photos live in the <Link href="/vault">Vault</Link>.</> : null}
      </p>

      <div className="grid">
        <Stat label="Documents" value={rows.length} />
        <Stat label="Renew within 60 days" value={soon} yes={soon > 0} />
        <Stat label="Expired" value={expired} yes={expired > 0} />
      </div>

      {rows.length === 0 ? (
        <Empty label="documents" />
      ) : (
        <table className="tbl">
          <thead>
            <tr>
              <th>Document</th>
              <th>Type</th>
              <th>Reference</th>
              <th>Kept by</th>
              <th>Expiry / renewal</th>
              <th>Status</th>
              {canEdit ? <th aria-label="Actions" /> : null}
            </tr>
          </thead>
          <tbody>
            {rows.map(r => {
              const d = r.due_date ? daysTo(r.due_date, today) : null
              return (
                <tr key={r.id}>
                  <td data-label="Document">{r.title} <SampleTag r={r} /></td>
                  <td data-label="Type">{m(r, 'type')}</td>
                  <td data-label="Reference">{m(r, 'ref')}</td>
                  <td data-label="Kept by">{m(r, 'holder')}</td>
                  <td data-label="Expiry / renewal">
                    {r.due_date ?? 'No expiry'}
                    {d !== null && d < 0 ? <span className="pill overdue" style={{ marginLeft: 6 }}>expired</span> : null}
                    {d !== null && d >= 0 && d <= 60 ? <span className="pill pending" style={{ marginLeft: 6 }}>in {d} days</span> : null}
                  </td>
                  <td data-label="Status"><span className={`pill ${r.status}`}>{r.status}</span></td>
                  {canEdit ? (
                    <td data-label="" className="act"><RowActions tab="documents" record={toEditable(r)} /></td>
                  ) : null}
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </>
  )
}
