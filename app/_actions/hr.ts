'use server'

import { revalidatePath } from 'next/cache'
import { supabase } from '@/lib/supabase'
import { assertTab, Forbidden, getCurrentUser } from '@/lib/auth'
import type { SessionUser } from '@/lib/perms'
import type { Rec } from '@/lib/records'
import type { FieldDef } from '@/lib/record-fields'
import { esc } from '@/lib/brief'
import {
  ATTENDANCE_FIELDS, CANDIDATE_FIELDS, CANDIDATE_STAGES, CLAIM_FIELDS, HR_SETTINGS_FIELDS, LEAVE_FIELDS,
  ONBOARDING_ITEMS, RECEIPT_MAX_BYTES, RECEIPT_TYPES, daysLeft, hoursBetween, lateness, nowMYT,
  rangeLabel, workingDays,
} from '@/lib/hr'
import {
  RECEIPT_BUCKET, adjustLeaveLeft, cleanValues, getHrSettings, myStaff, notifyOwner, rowById, rowsOf,
  saveHrSettingsRow, syncLeaveStatus,
} from '@/app/hr/data'

// Every HR change goes through here. Two kinds of door:
//  • Manager actions (approve leave, fix attendance, pay claims, hiring) check the
//    tab's EDIT right on the server, like every other tab.
//  • My HR actions (clock in/out, apply for leave, submit a claim) only need a
//    signed-in user linked to a staff record, and ALWAYS act on that user's own
//    record — a staff id is never taken from the browser.

type Result = { ok: boolean; message: string }
const fail = (message: string): Result => ({ ok: false, message })
const LINK_NOTE = "Ask your admin to link your login to your staff record (Staff → App login)."

function refresh(...paths: string[]) {
  for (const p of new Set([...paths, '/'])) revalidatePath(p)
}

/** Manager door: edit rights on the tab, else a friendly refusal. */
async function guard(tab: string): Promise<SessionUser | Result> {
  try {
    return await assertTab(tab, 'edit')
  } catch (e) {
    if (e instanceof Forbidden) return fail(`You need edit rights on ${tab[0].toUpperCase() + tab.slice(1)} for that.`)
    throw e
  }
}
const denied = (g: SessionUser | Result): g is Result => 'ok' in g

/** My HR door: any signed-in staff login (never a customer portal login), plus its own staff record. */
async function meGuard(): Promise<{ user: SessionUser; staff: Rec } | Result> {
  const user = await getCurrentUser()
  if (!user || user.mustChangePassword || user.portalCustomerId) return fail('Please sign in again.')
  const staff = await myStaff(user)
  if (!staff) return fail(LINK_NOTE)
  if (staff.status === 'resigned') return fail('Your staff record is marked as resigned. Ask your admin if this is wrong.')
  return { user, staff }
}

/** Work out the days of a leave request (Mon–Fri; 0.5 for a half day). */
function leaveDays(start: string, endIn: unknown, halfIn: unknown): { end: string; days: number; half: boolean } | Result {
  const end = typeof endIn === 'string' && endIn ? endIn : start
  if (end < start) return fail('The last day is before the first day.')
  const half = halfIn === 'yes'
  if (half && end !== start) return fail('A half day must start and end on the same day.')
  const work = workingDays(start, end)
  if (work === 0) return fail('Those dates fall on a weekend — pick at least one working day.')
  if (work > 120) return fail('That is a very long leave — please split it up or ask your admin.')
  return { end, days: half ? 0.5 : work, half }
}

/** Would this leave overlap another pending/approved leave of the same person? */
async function overlaps(staffId: number, start: string, end: string, exceptId?: number): Promise<boolean> {
  const leaves = await rowsOf('leave')
  return leaves.some(l =>
    l.id !== exceptId && Number(l.meta?.staff_id) === staffId && (l.status === 'pending' || l.status === 'approved') &&
    !!l.due_date && l.due_date <= end && String(l.meta?.end_date || l.due_date) >= start)
}

/** Balance check for types with a yearly entitlement (Annual, Medical). Pending requests count too. */
async function balanceProblem(staff: Rec, type: string, start: string, days: number): Promise<string | null> {
  const year = start.slice(0, 4)
  const leaves = await rowsOf('leave')
  const left0 = daysLeft(staff, leaves, type, year)
  if (left0 === null) return null
  const pending = leaves
    .filter(l => Number(l.meta?.staff_id) === staff.id && l.meta?.type === type && l.status === 'pending' && (l.due_date ?? '').startsWith(year))
    .reduce((s, l) => s + Number(l.meta?.days || 0), 0)
  const left = left0 - pending
  return days > left ? `Only ${left} ${type.toLowerCase()} leave day${left === 1 ? '' : 's'} left for ${year} (pending requests included).` : null
}

/** Annual leave moving in or out of 'approved' changes the staff record's days left. */
async function settleBalance(row: Rec, wasApproved: boolean, nowApproved: boolean) {
  if (row.meta?.type !== 'Annual' || wasApproved === nowApproved || !row.meta?.staff_id) return
  const days = Number(row.meta.days || 0)
  await adjustLeaveLeft(Number(row.meta.staff_id), nowApproved ? -days : days, (row.due_date || nowMYT().date).slice(0, 4))
}

// =====================================================================
// MY HR — clock in / out
// =====================================================================
async function todaysEntry(staffId: number, date: string): Promise<Rec | null> {
  const { data } = await supabase.from('records').select('*')
    .eq('category', 'attendance').eq('due_date', date).eq('meta->>staff_id', String(staffId))
    .order('created_at', { ascending: true }).limit(1)
  const r = data?.[0]
  return r ? ({ ...r, meta: r.meta ?? {} } as Rec) : null
}

export async function clockIn(): Promise<Result> {
  const g = await meGuard()
  if ('ok' in g) return g
  const { user, staff } = g
  const { date, time } = nowMYT()
  const existing = await todaysEntry(staff.id, date)
  if (existing && existing.status !== 'absent') return fail(`You already clocked in today at ${existing.meta.in ?? '—'}.`)
  const settings = await getHrSettings()
  const late = lateness(time, settings)
  const meta = { ...(existing?.meta ?? {}), staff_id: staff.id, username: user.username, in: time, ...late }
  const { error } = existing
    ? await supabase.from('records').update({ status: 'in', meta }).eq('id', existing.id)
    : await supabase.from('records').insert({ category: 'attendance', title: staff.title, status: 'in', amount: 0, due_date: date, meta })
  if (error) return fail('Could not clock you in. Try again.')
  refresh('/me', '/attendance', '/staff')
  return { ok: true, message: late.late ? `Clocked in at ${time} — ${late.late_min} min late.` : `Clocked in at ${time}. Have a good day!` }
}

export async function clockOut(): Promise<Result> {
  const g = await meGuard()
  if ('ok' in g) return g
  const { date, time } = nowMYT()
  const entry = await todaysEntry(g.staff.id, date)
  if (!entry || entry.status === 'absent') return fail('You have not clocked in today.')
  if (entry.status === 'done') return fail(`You already clocked out today at ${entry.meta.out ?? '—'}.`)
  const hours = hoursBetween(String(entry.meta.in ?? time), time)
  const { error } = await supabase.from('records').update({ status: 'done', meta: { ...entry.meta, out: time, hours } }).eq('id', entry.id)
  if (error) return fail('Could not clock you out. Try again.')
  refresh('/me', '/attendance', '/staff')
  return { ok: true, message: `Clocked out at ${time} — ${hours} hours today.` }
}

// =====================================================================
// MY HR — leave
// =====================================================================
export async function applyLeave(values: Record<string, string>): Promise<Result> {
  const g = await meGuard()
  if ('ok' in g) return g
  const { user, staff } = g
  const c = cleanValues(LEAVE_FIELDS, values)
  if (!c.ok) return c
  const start = String(c.patch.due_date)
  const type = String(c.meta.type)
  const d = leaveDays(start, c.meta.end_date, c.meta.half_day)
  if ('ok' in d) return d
  if (await overlaps(staff.id, start, d.end)) return fail('You already have leave on some of those days.')
  const problem = await balanceProblem(staff, type, start, d.days)
  if (problem) return fail(problem)

  const { error } = await supabase.from('records').insert({
    category: 'leave', title: staff.title, status: 'pending', amount: 0, due_date: start, notes: c.patch.notes ?? null,
    meta: { staff_id: staff.id, username: user.username, type, end_date: d.end, days: d.days, ...(d.half ? { half_day: true } : {}) },
  })
  if (error) return fail('Could not send your request. Try again.')
  await notifyOwner(
    `🌴 <b>New leave request</b>\n${esc(staff.title)} — ${esc(type)}, ${esc(rangeLabel(start, d.end))} (${d.days} day${d.days === 1 ? '' : 's'})` +
    (c.patch.notes ? `\nReason: ${esc(c.patch.notes, 200)}` : '') + `\nApprove it in the app → Leave.`,
  )
  refresh('/me', '/leave')
  return { ok: true, message: 'Leave request sent. You will see it here once it is approved.' }
}

export async function cancelMyLeave(id: number): Promise<Result> {
  const g = await meGuard()
  if ('ok' in g) return g
  const row = await rowById(id, 'leave')
  if (!row || Number(row.meta.staff_id) !== g.staff.id) return fail('That request is not yours.')
  if (row.status !== 'pending') return fail('Only a pending request can be cancelled. Ask your manager to cancel approved leave.')
  const { error } = await supabase.from('records').update({ status: 'cancelled' }).eq('id', id).eq('status', 'pending')
  if (error) return fail('Could not cancel. Try again.')
  refresh('/me', '/leave')
  return { ok: true, message: 'Request cancelled.' }
}

// =====================================================================
// MY HR — claims (+ receipt upload straight to private storage)
// =====================================================================
const EXT: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif', 'application/pdf': 'pdf',
}

/**
 * Step 1 of a receipt upload: a one-time signed upload link for a path the SERVER
 * chooses (claims/u<user id>/…). The browser sends the file straight to storage,
 * so big phone photos never pass through the app (server actions cap at 1 MB).
 */
export async function receiptUploadUrl(mime: string, size: number): Promise<{ ok: true; url: string; path: string } | Result> {
  const g = await meGuard()
  if ('ok' in g) return g
  if (!RECEIPT_TYPES.includes(mime)) return fail('Receipts must be a photo (JPG, PNG, WebP, HEIC) or a PDF.')
  if (!(size > 0) || size > RECEIPT_MAX_BYTES) return fail('That file is bigger than 5 MB. Take a smaller photo and try again.')
  const path = `claims/u${g.user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${EXT[mime]}`
  const { data, error } = await supabase.storage.from(RECEIPT_BUCKET).createSignedUploadUrl(path)
  if (error || !data) return fail('Could not prepare the upload. Is the "vault" storage bucket set up?')
  return { ok: true, url: data.signedUrl, path: data.path }
}

/** Step 2 check: the uploaded file is really there, belongs to this user and is within limits. */
async function checkReceipt(path: unknown, userId: number): Promise<string | null | Result> {
  if (path === undefined || path === null || path === '') return null
  if (typeof path !== 'string' || !new RegExp(`^claims/u${userId}/[\\w.-]+$`).test(path)) return fail('That receipt upload is not valid. Attach it again.')
  const { data, error } = await supabase.storage.from(RECEIPT_BUCKET).info(path)
  if (error || !data) return fail("The receipt didn't finish uploading. Attach it again.")
  const size = Number((data as any).size ?? 0)
  const type = String((data as any).contentType ?? '')
  if (size > RECEIPT_MAX_BYTES || (type && !RECEIPT_TYPES.includes(type))) {
    await supabase.storage.from(RECEIPT_BUCKET).remove([path])
    return fail('Receipts must be a photo or PDF up to 5 MB.')
  }
  return path
}

export async function submitClaim(values: Record<string, string>): Promise<Result> {
  const g = await meGuard()
  if ('ok' in g) return g
  const { user, staff } = g
  const c = cleanValues(CLAIM_FIELDS, values)
  if (!c.ok) return c
  const amount = Number(c.patch.amount ?? 0)
  if (!(amount > 0)) return fail('Enter the amount you paid.')
  if (amount > 100_000) return fail('That amount looks too big for a claim. Check it again.')
  const receipt = await checkReceipt(values?.['meta.receipt_path'], user.id)
  if (receipt && typeof receipt === 'object') return receipt

  const { error } = await supabase.from('records').insert({
    category: 'claim', title: String(c.patch.title), status: 'pending', amount, due_date: c.patch.due_date, notes: c.patch.notes ?? null,
    meta: {
      claim_type: c.meta.claim_type, username: user.username, staff_name: staff.title, staff_id: staff.id,
      ...(c.meta.business ? { business: c.meta.business } : {}), ...(receipt ? { receipt_path: receipt } : {}),
    },
  })
  if (error) return fail('Could not send your claim. Try again.')
  await notifyOwner(
    `🧾 <b>New expense claim</b>\n${esc(staff.title)} — ${esc(c.patch.title)} (${esc(c.meta.claim_type)})\nRM ${amount.toFixed(2)}` +
    `${receipt ? ' · receipt attached' : ' · no receipt'}\nApprove it in the app → Claims.`,
  )
  refresh('/me', '/claims')
  return { ok: true, message: 'Claim sent for approval.' }
}

export async function cancelMyClaim(id: number): Promise<Result> {
  const g = await meGuard()
  if ('ok' in g) return g
  const row = await rowById(id, 'claim')
  if (!row || Number(row.meta.staff_id) !== g.staff.id) return fail('That claim is not yours.')
  if (row.status !== 'pending') return fail('Only a pending claim can be withdrawn.')
  const { error } = await supabase.from('records').delete().eq('id', id).eq('status', 'pending')
  if (error) return fail('Could not withdraw the claim. Try again.')
  if (row.meta.receipt_path) await supabase.storage.from(RECEIPT_BUCKET).remove([row.meta.receipt_path])
  refresh('/me', '/claims')
  return { ok: true, message: 'Claim withdrawn.' }
}

// =====================================================================
// LEAVE — managers
// =====================================================================
export async function decideLeave(id: number, to: 'approved' | 'rejected' | 'cancelled'): Promise<Result> {
  const g = await guard('leave')
  if (denied(g)) return g
  if (!['approved', 'rejected', 'cancelled'].includes(to)) return fail('Unknown decision.')
  const row = await rowById(id, 'leave')
  if (!row) return fail('That request no longer exists.')
  const allowedFrom: Record<string, string[]> = { approved: ['pending'], rejected: ['pending', 'approved'], cancelled: ['pending', 'approved'] }
  if (!allowedFrom[to].includes(row.status)) return fail(`This request is already ${row.status}.`)
  const meta = { ...row.meta, decided_by: g.displayName, decided_on: nowMYT().date }
  const { data, error } = await supabase.from('records').update({ status: to, meta }).eq('id', id).eq('status', row.status).select('id')
  if (error) return fail('Could not save. Try again.')
  if (!data?.length) return fail('Someone else just changed this request. Refresh the page.')
  await settleBalance(row, row.status === 'approved', to === 'approved')
  await syncLeaveStatus()
  refresh('/leave', '/staff', '/me')
  return { ok: true, message: `Leave ${to} for ${row.title}.` }
}

/** A manager records leave for someone (e.g. a phoned-in MC). */
export async function addLeaveFor(values: Record<string, string>): Promise<Result> {
  const g = await guard('leave')
  if (denied(g)) return g
  const staff = await rowById(Number(values?.['meta.staff_id']), 'staff')
  if (!staff) return fail('Pick a staff member.')
  const c = cleanValues(LEAVE_FIELDS, values)
  if (!c.ok) return c
  const status = values?.status === 'pending' ? 'pending' : 'approved'
  const start = String(c.patch.due_date)
  const d = leaveDays(start, c.meta.end_date, c.meta.half_day)
  if ('ok' in d) return d
  if (await overlaps(staff.id, start, d.end)) return fail(`${staff.title} already has leave on some of those days.`)
  const { data: added, error } = await supabase.from('records').insert({
    category: 'leave', title: staff.title, status, amount: 0, due_date: start, notes: c.patch.notes ?? null,
    meta: {
      staff_id: staff.id, username: staff.meta.username ?? null, type: c.meta.type, end_date: d.end, days: d.days,
      ...(d.half ? { half_day: true } : {}), ...(status === 'approved' ? { decided_by: g.displayName, decided_on: nowMYT().date } : {}),
    },
  }).select('*').single()
  if (error || !added) return fail('Could not save. Try again.')
  await settleBalance({ ...added, meta: added.meta ?? {} } as Rec, false, status === 'approved')
  await syncLeaveStatus()
  refresh('/leave', '/staff', '/me')
  return { ok: true, message: `Leave added for ${staff.title}.` }
}

export async function deleteLeave(id: number): Promise<Result> {
  const g = await guard('leave')
  if (denied(g)) return g
  const row = await rowById(id, 'leave')
  if (!row) return fail('That request no longer exists.')
  const { error } = await supabase.from('records').delete().eq('id', id).eq('category', 'leave')
  if (error) return fail('Could not delete. Try again.')
  await settleBalance(row, row.status === 'approved', false)
  await syncLeaveStatus()
  refresh('/leave', '/staff', '/me')
  return { ok: true, message: 'Deleted.' }
}

// =====================================================================
// ATTENDANCE — managers
// =====================================================================
const STAFF_PICK: FieldDef = { key: 'meta.staff_id', label: 'Staff', type: 'text', required: true }

/** Add or fix one attendance entry. Hours and lateness are worked out again. */
export async function saveAttendance(id: number | null, values: Record<string, string>): Promise<Result> {
  const g = await guard('attendance')
  if (denied(g)) return g
  const c = cleanValues([STAFF_PICK, ...ATTENDANCE_FIELDS], values)
  if (!c.ok) return c
  const staff = await rowById(Number(c.meta.staff_id), 'staff')
  if (!staff) return fail('Pick a staff member.')
  const existing = id === null ? null : await rowById(id, 'attendance')
  if (id !== null && !existing) return fail('That entry no longer exists.')
  const date = String(c.patch.due_date)
  const dup = await todaysEntry(staff.id, date)
  if (dup && dup.id !== id) return fail(`${staff.title} already has an entry on ${date} — edit that one instead.`)

  let status = String(c.patch.status)
  const inT = c.meta.in as string | undefined
  const outT = c.meta.out as string | undefined
  // Clean the old worked-out fields, then fill them again from the new times.
  const { in: _i, out: _o, hours: _h, late: _l, late_min: _m, ...rest } = existing?.meta ?? {}
  const meta: Record<string, unknown> = { ...rest, staff_id: staff.id, username: staff.meta.username ?? existing?.meta.username ?? null, fixed_by: g.displayName }
  if (status !== 'absent') {
    if (!inT) return fail('Enter the clock-in time (or pick "Absent").')
    Object.assign(meta, { in: inT }, lateness(inT, await getHrSettings()))
    if (outT) {
      if (outT <= inT) return fail('Clock out must be after clock in.')
      Object.assign(meta, { out: outT, hours: hoursBetween(inT, outT) })
      status = 'done'
    } else status = 'in'
  }
  const row = { title: staff.title, status, due_date: date, notes: c.patch.notes ?? null, meta }
  const { error } = id === null
    ? await supabase.from('records').insert({ ...row, category: 'attendance', amount: 0 })
    : await supabase.from('records').update(row).eq('id', id).eq('category', 'attendance')
  if (error) return fail('Could not save. Try again.')
  refresh('/attendance', '/me', '/staff')
  return { ok: true, message: 'Saved.' }
}

export async function deleteAttendance(id: number): Promise<Result> {
  const g = await guard('attendance')
  if (denied(g)) return g
  const { error } = await supabase.from('records').delete().eq('id', id).eq('category', 'attendance')
  if (error) return fail('Could not delete. Try again.')
  refresh('/attendance', '/me', '/staff')
  return { ok: true, message: 'Deleted.' }
}

/** Mark someone absent today from the today board. */
export async function markAbsent(staffId: number): Promise<Result> {
  const g = await guard('attendance')
  if (denied(g)) return g
  const staff = await rowById(staffId, 'staff')
  if (!staff) return fail('That staff member no longer exists.')
  const { date } = nowMYT()
  if (await todaysEntry(staff.id, date)) return fail(`${staff.title} already has an entry today.`)
  const { error } = await supabase.from('records').insert({
    category: 'attendance', title: staff.title, status: 'absent', amount: 0, due_date: date,
    meta: { staff_id: staff.id, username: staff.meta.username ?? null, fixed_by: g.displayName },
  })
  if (error) return fail('Could not save. Try again.')
  refresh('/attendance', '/staff')
  return { ok: true, message: `${staff.title} marked absent today.` }
}

/** Work start time + grace period (Admins only). */
export async function saveHrSettings(values: Record<string, string>): Promise<Result> {
  const user = await getCurrentUser()
  if (!user || !user.isAdmin || user.mustChangePassword) return fail('Only an Admin can change the work start time.')
  const c = cleanValues(HR_SETTINGS_FIELDS, values)
  if (!c.ok) return c
  const grace = Number(c.meta.grace_min)
  if (grace > 240) return fail('Grace period must be 240 minutes or less.')
  const { error } = await saveHrSettingsRow({ start_time: String(c.meta.start_time), grace_min: Math.round(grace) })
  if (error) return fail('Could not save. Try again.')
  refresh('/attendance', '/me')
  return { ok: true, message: 'Saved. New clock-ins use the new start time.' }
}

// =====================================================================
// CLAIMS — managers (approve → a pending Cash Out row; paid → that row paid)
// =====================================================================
export async function decideClaim(id: number, to: 'approved' | 'rejected' | 'paid'): Promise<Result> {
  const g = await guard('claims')
  if (denied(g)) return g
  const row = await rowById(id, 'claim')
  if (!row) return fail('That claim no longer exists.')
  const today = nowMYT().date
  const who = row.meta.staff_name || row.meta.username || 'staff'
  const sample = row.meta.sample ? { sample: true } : {}
  const cashOut = (status: string) => ({
    category: 'cash_out', title: `Staff claim — ${who}: ${row.title}`.slice(0, 200), amount: row.amount, status, due_date: today,
    meta: { category: 'Staff claim', claim_id: row.id, ...(row.meta.business ? { business: row.meta.business } : {}), ...sample },
  })
  // Claim the row's current status first, so a double click can't post twice.
  const claimStatus = async (from: string[], meta: Record<string, unknown>) => {
    const { data } = await supabase.from('records').update({ status: to, meta }).eq('id', id).in('status', from).select('id')
    return !!data?.length
  }
  const decided = { decided_by: g.displayName, decided_on: today }

  if (to === 'approved') {
    if (row.status !== 'pending') return fail(`This claim is already ${row.status}.`)
    if (!(await claimStatus(['pending'], { ...row.meta, ...decided }))) return fail('Someone else just changed this claim. Refresh the page.')
    const { data: co, error } = await supabase.from('records').insert(cashOut('pending')).select('id').single()
    if (error || !co) {
      await supabase.from('records').update({ status: 'pending', meta: row.meta }).eq('id', id)
      return fail('Could not add it to Cash Out — the claim is still pending. Try again.')
    }
    await supabase.from('records').update({ meta: { ...row.meta, ...decided, cash_out_id: co.id } }).eq('id', id)
    refresh('/claims', '/cash-out', '/me')
    return { ok: true, message: `Approved. ${row.title} is now in Cash Out as pending.` }
  }

  if (to === 'paid') {
    if (row.status !== 'approved') return fail('Approve the claim first, then mark it paid.')
    if (!(await claimStatus(['approved'], { ...row.meta, paid_on: today }))) return fail('Someone else just changed this claim. Refresh the page.')
    const coId = Number(row.meta.cash_out_id)
    const linked = coId ? await rowById(coId, 'cash_out') : null
    if (linked) {
      await supabase.from('records').update({ status: 'paid', due_date: today }).eq('id', linked.id)
    } else {
      // Approved before Cash Out was linked (or the row was deleted): add it as paid now.
      const { data: co } = await supabase.from('records').insert(cashOut('paid')).select('id').single()
      if (co) await supabase.from('records').update({ meta: { ...row.meta, paid_on: today, cash_out_id: co.id } }).eq('id', id)
    }
    refresh('/claims', '/cash-out', '/me')
    return { ok: true, message: `Marked paid — ${row.title}.` }
  }

  if (to === 'rejected') {
    if (row.status !== 'pending' && row.status !== 'approved') return fail(`A ${row.status} claim can't be rejected.`)
    const coId = Number(row.meta.cash_out_id)
    const linked = coId ? await rowById(coId, 'cash_out') : null
    if (linked && linked.status !== 'pending') return fail('Its Cash Out entry is already marked paid — fix that in Cash Out first.')
    const { cash_out_id: _c, ...meta } = row.meta
    if (!(await claimStatus(['pending', 'approved'], { ...meta, ...decided }))) return fail('Someone else just changed this claim. Refresh the page.')
    if (linked) await supabase.from('records').delete().eq('id', linked.id).eq('status', 'pending')
    refresh('/claims', '/cash-out', '/me')
    return { ok: true, message: `Rejected — ${row.title}.${linked ? ' Its pending Cash Out entry was removed.' : ''}` }
  }
  return fail('Unknown decision.')
}

export async function deleteClaim(id: number): Promise<Result> {
  const g = await guard('claims')
  if (denied(g)) return g
  const row = await rowById(id, 'claim')
  if (!row) return fail('That claim no longer exists.')
  const coId = Number(row.meta.cash_out_id)
  if (coId) await supabase.from('records').delete().eq('id', coId).eq('category', 'cash_out').eq('status', 'pending')
  const { error } = await supabase.from('records').delete().eq('id', id).eq('category', 'claim')
  if (error) return fail('Could not delete. Try again.')
  if (row.meta.receipt_path) await supabase.storage.from(RECEIPT_BUCKET).remove([row.meta.receipt_path])
  refresh('/claims', '/cash-out', '/me')
  return { ok: true, message: 'Claim deleted (a paid Cash Out entry, if any, stays).' }
}

// =====================================================================
// HIRING — candidates (job openings use the generic editor)
// =====================================================================
const JOB_PICK: FieldDef = { key: 'meta.job_id', label: 'Job', type: 'text', required: true }

export async function saveCandidate(id: number | null, values: Record<string, string>): Promise<Result> {
  const g = await guard('hiring')
  if (denied(g)) return g
  const c = cleanValues([JOB_PICK, ...CANDIDATE_FIELDS], values)
  if (!c.ok) return c
  const job = await rowById(Number(c.meta.job_id), 'job')
  if (!job) return fail('Pick the job they applied for.')
  const existing = id === null ? null : await rowById(id, 'candidate')
  if (id !== null && !existing) return fail('That candidate no longer exists.')
  // Keep fields this form doesn't show (onboarding checklist, staff link…).
  const meta: Record<string, unknown> = { ...(existing?.meta ?? {}) }
  for (const k of ['email', 'phone', 'source']) delete meta[k]
  Object.assign(meta, c.meta, { job_id: job.id })
  const status = existing?.status === 'hired' ? 'hired' : String(c.patch.status)
  const row = { title: String(c.patch.title), status, due_date: c.patch.due_date ?? null, notes: c.patch.notes ?? null, meta }
  const { error } = id === null
    ? await supabase.from('records').insert({ ...row, category: 'candidate', amount: 0 })
    : await supabase.from('records').update(row).eq('id', id).eq('category', 'candidate')
  if (error) return fail('Could not save. Try again.')
  refresh('/hiring')
  return { ok: true, message: id === null ? 'Candidate added.' : 'Saved.' }
}

/** Quick move along the pipeline. Moving to "hired" runs the full hire. */
export async function moveCandidate(id: number, stage: string): Promise<Result> {
  if (stage === 'hired') return hireCandidate(id)
  const g = await guard('hiring')
  if (denied(g)) return g
  if (!(CANDIDATE_STAGES as readonly string[]).includes(stage)) return fail('Unknown stage.')
  const row = await rowById(id, 'candidate')
  if (!row) return fail('That candidate no longer exists.')
  if (row.status === 'hired') return fail('Already hired — their staff record exists.')
  const { error } = await supabase.from('records').update({ status: stage }).eq('id', id)
  if (error) return fail('Could not move. Try again.')
  refresh('/hiring')
  return { ok: true, message: `${row.title} → ${stage}.` }
}

/** Hire: a staff record on probation from today + an onboarding checklist on the candidate. */
export async function hireCandidate(id: number): Promise<Result> {
  const g = await guard('hiring')
  if (denied(g)) return g
  const row = await rowById(id, 'candidate')
  if (!row) return fail('That candidate no longer exists.')
  if (row.status === 'hired' || row.meta.staff_id) return fail(`${row.title} is already hired.`)
  const job = row.meta.job_id ? await rowById(Number(row.meta.job_id), 'job') : null
  const today = nowMYT().date
  // Claim the candidate first so a double click can't create two staff records.
  const { data: claimed } = await supabase.from('records').update({ status: 'hired' }).eq('id', id).neq('status', 'hired').select('id')
  if (!claimed?.length) return fail(`${row.title} is already hired.`)
  const { data: staff, error } = await supabase.from('records').insert({
    category: 'staff', title: row.title, status: 'probation', amount: 0, due_date: today,
    notes: `Hired from Hiring${job ? ` (${job.title})` : ''}.`,
    meta: {
      role: job?.title ?? null, department: job?.meta.department ?? null, phone: row.meta.phone ?? null, email: row.meta.email ?? null,
      annual_leave: 14, medical_leave: 14, leave_left: 14, candidate_id: row.id, ...(row.meta.sample ? { sample: true } : {}),
    },
  }).select('id').single()
  if (error || !staff) {
    await supabase.from('records').update({ status: row.status }).eq('id', id)
    return fail('Could not create the staff record. Try again.')
  }
  const onboarding = Object.fromEntries(ONBOARDING_ITEMS.map(i => [i.key, false]))
  await supabase.from('records').update({ meta: { ...row.meta, staff_id: staff.id, hired_on: today, onboarding } }).eq('id', id)
  // One opening filled: count it down and close the job at zero.
  if (job && Number(job.meta.openings) > 0) {
    const left = Number(job.meta.openings) - 1
    await supabase.from('records').update({ meta: { ...job.meta, openings: left }, ...(left === 0 ? { status: 'closed' } : {}) }).eq('id', job.id)
  }
  refresh('/hiring', '/staff')
  return { ok: true, message: `${row.title} hired! Added to Staff on probation — work through the onboarding checklist. Add their salary in Staff.` }
}

export async function toggleOnboarding(id: number, key: string): Promise<Result> {
  const g = await guard('hiring')
  if (denied(g)) return g
  if (!ONBOARDING_ITEMS.some(i => i.key === key)) return fail('Unknown checklist item.')
  const row = await rowById(id, 'candidate')
  if (!row || row.status !== 'hired') return fail('That new hire no longer exists.')
  const onboarding = { ...(row.meta.onboarding ?? {}), [key]: !row.meta.onboarding?.[key] }
  const { error } = await supabase.from('records').update({ meta: { ...row.meta, onboarding } }).eq('id', id)
  if (error) return fail('Could not save. Try again.')
  refresh('/hiring')
  return { ok: true, message: 'Saved.' }
}

export async function deleteCandidate(id: number): Promise<Result> {
  const g = await guard('hiring')
  if (denied(g)) return g
  const { error } = await supabase.from('records').delete().eq('id', id).eq('category', 'candidate')
  if (error) return fail('Could not delete. Try again.')
  refresh('/hiring')
  return { ok: true, message: 'Candidate removed (their staff record, if hired, stays).' }
}
