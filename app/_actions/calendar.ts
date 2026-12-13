'use server'

import { revalidatePath } from 'next/cache'
import { supabase } from '@/lib/supabase'
import { assertAdmin, assertTab, Forbidden, getCurrentUser } from '@/lib/auth'
import { can } from '@/lib/perms'
import { RECORD_FORMS, type TabForm } from '@/lib/record-fields'
import { APPOINTMENT_STATUSES } from '@/lib/forms/calendar'
import { syncAppointment, disconnectGoogle, type ApptForSync } from '@/lib/google-calendar'
import { finishPatch, isForUser, safeLink, type ReminderLike } from '@/lib/reminders'
import { isEmail } from '@/lib/email'

// Server actions for Appointments, Reminders and the Google connection.
// Appointments ALWAYS save here (never through the generic saveRecord) so every
// create / edit / cancel / delete is pushed to Google Calendar. A Google problem
// never blocks the save: the row is saved, and a small "not synced" note is shown.

export type CalResult = { ok: boolean; message: string; note?: string }

const DENIED: CalResult = { ok: false, message: "You don't have edit rights here." }

function refresh() {
  // The bell lives in the shared layout, so refresh every page.
  revalidatePath('/', 'layout')
}

async function guard(tab: string): Promise<CalResult | null> {
  try {
    await assertTab(tab, 'edit')
    return null
  } catch (e) {
    if (e instanceof Forbidden) return DENIED
    throw e
  }
}

/**
 * Check + tidy the form values exactly like the generic saveRecord does. Returns the
 * column patch (meta merged into the existing meta), or an error message.
 */
function cleanValues(form: TabForm, values: Record<string, unknown>, existingMeta: Record<string, unknown>):
  { patch: Record<string, unknown>; meta: Record<string, unknown> } | { error: string } {
  const patch: Record<string, unknown> = {}
  const meta: Record<string, unknown> = { ...existingMeta }
  for (const f of form.fields) {
    const raw = values?.[f.key]
    let v: unknown = typeof raw === 'string' ? raw.trim() : raw ?? ''
    if (f.required && (v === '' || v === null)) return { error: `Please fill in "${f.label}".` }
    if (f.type === 'number') {
      if (v === '' || v === null) v = null
      else {
        const n = Number(v)
        if (!Number.isFinite(n) || n < 0 || n > 1e12) return { error: `"${f.label}" must be a number.` }
        v = Math.round(n * 100) / 100
      }
    } else if (f.type === 'date') {
      if (v === '') v = null
      else if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return { error: `"${f.label}" must be a date.` }
    } else if (f.type === 'time') {
      if (v === '') v = null
      else if (typeof v !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) return { error: `"${f.label}" must be a time like 09:30.` }
    } else if (f.type === 'select') {
      if (v === '' && f.key === 'status') v = form.defaultStatus
      if (typeof v !== 'string' || v.length > 40) return { error: `Pick a "${f.label}".` }
      if (f.options && !f.options.includes(v)) return { error: `Pick a "${f.label}".` }
      if (v === '') v = null
    } else {
      v = String(v ?? '').slice(0, f.type === 'textarea' ? 2000 : 200)
      if (v === '' && !f.required) v = null
    }
    if (f.key.startsWith('meta.')) {
      const k = f.key.slice(5)
      if (v === null) delete meta[k]
      else meta[k] = v
    } else if (f.key === 'amount') patch.amount = v ?? 0
    else patch[f.key] = v
  }
  return { patch, meta }
}

const posInt = (v: unknown) => {
  const n = Number(v)
  return Number.isInteger(n) && n > 0 ? n : null
}

// ============================================================
// APPOINTMENTS
// ============================================================

/** Push to Google and store the event id (or the failure) on the row. Returns a note on failure. */
async function pushToGoogle(row: ApptForSync, deleted = false): Promise<string | undefined> {
  const res = await syncAppointment(row, { deleted })
  if (res.skipped || deleted) return res.synced || res.skipped ? undefined : 'Deleted here, but Google Calendar could not be updated.'
  const meta = { ...(row.meta ?? {}) }
  if (res.gcalId) meta.gcal_id = res.gcalId
  else delete meta.gcal_id
  if (res.synced) delete meta.gcal_error
  else meta.gcal_error = new Date().toISOString()
  await supabase.from('records').update({ meta }).eq('id', row.id).eq('category', 'appointment')
  return res.synced ? undefined : 'Saved, but not synced to Google Calendar yet (it will retry on the next change).'
}

export async function saveAppointment(
  id: number | null,
  values: Record<string, unknown>,
  extra: { lead_id?: unknown; customer_id?: unknown } = {},
): Promise<CalResult> {
  const denied = await guard('appointments')
  if (denied) return denied
  const form = RECORD_FORMS['appointments']

  let existingMeta: Record<string, unknown> = {}
  if (id !== null) {
    const { data: row } = await supabase.from('records').select('category, meta').eq('id', id).maybeSingle<{ category: string; meta: Record<string, unknown> | null }>()
    if (!row || row.category !== 'appointment') return { ok: false, message: 'That appointment no longer exists.' }
    existingMeta = row.meta ?? {}
  }
  const c = cleanValues(form, values, existingMeta)
  if ('error' in c) return { ok: false, message: c.error }
  const { patch, meta } = c

  if (meta.customer_email && !isEmail(meta.customer_email)) return { ok: false, message: 'The customer email does not look right.' }
  if (meta.duration_min != null) {
    const d = Number(meta.duration_min)
    if (d < 5 || d > 1440) return { ok: false, message: 'How long must be between 5 and 1440 minutes.' }
    meta.duration_min = Math.round(d)
  }
  const lead = posInt(extra.lead_id), cust = posInt(extra.customer_id)
  // Only link to a lead / customer that really exists.
  const exists = async (rid: number, cat: string) =>
    !!(await supabase.from('records').select('id').eq('id', rid).eq('category', cat).maybeSingle()).data
  if (lead && (await exists(lead, 'lead'))) meta.lead_id = lead
  if (cust && (await exists(cust, 'customer'))) meta.customer_id = cust
  patch.meta = meta

  let saved: ApptForSync | null = null
  if (id === null) {
    patch.category = 'appointment'
    patch.amount = 0
    if (!patch.status) patch.status = form.defaultStatus
    const { data, error } = await supabase.from('records').insert(patch).select('id, title, status, due_date, notes, meta').single<ApptForSync>()
    if (error || !data) return { ok: false, message: 'Could not save. Try again.' }
    saved = data
  } else {
    const { data, error } = await supabase.from('records').update(patch).eq('id', id).eq('category', 'appointment').select('id, title, status, due_date, notes, meta').single<ApptForSync>()
    if (error || !data) return { ok: false, message: 'Could not save. Try again.' }
    saved = data
  }
  const note = await pushToGoogle(saved)
  refresh()
  return { ok: true, message: id === null ? 'Added the appointment.' : 'Saved.', note }
}

/** Quick buttons: Mark done / No-show / Cancel (or back to Scheduled). */
export async function setAppointmentStatus(id: number, status: string): Promise<CalResult> {
  const denied = await guard('appointments')
  if (denied) return denied
  if (!(APPOINTMENT_STATUSES as readonly string[]).includes(status)) return { ok: false, message: 'Unknown status.' }
  const { data, error } = await supabase.from('records').update({ status }).eq('id', id).eq('category', 'appointment')
    .select('id, title, status, due_date, notes, meta').maybeSingle<ApptForSync>()
  if (error || !data) return { ok: false, message: 'That appointment no longer exists.' }
  const note = await pushToGoogle(data)
  refresh()
  const label: Record<string, string> = { done: 'Marked as done.', 'no-show': 'Marked as a no-show.', cancelled: 'Cancelled.', scheduled: 'Back on the schedule.' }
  return { ok: true, message: label[status] ?? 'Saved.', note }
}

export async function deleteAppointment(id: number): Promise<CalResult> {
  const denied = await guard('appointments')
  if (denied) return denied
  const { data, error } = await supabase.from('records').delete().eq('id', id).eq('category', 'appointment')
    .select('id, title, status, due_date, notes, meta')
  if (error) return { ok: false, message: 'Could not delete. Try again.' }
  if (!data?.length) return { ok: false, message: 'That appointment no longer exists.' }
  const note = await pushToGoogle(data[0] as ApptForSync, true)
  refresh()
  return { ok: true, message: 'Deleted the appointment.', note }
}

// ============================================================
// REMINDERS
// ============================================================

export async function saveReminder(id: number | null, values: Record<string, unknown>): Promise<CalResult> {
  const denied = await guard('reminders')
  if (denied) return denied
  const form = RECORD_FORMS['reminders']
  let existingMeta: Record<string, unknown> = {}
  let existingDate: string | null = null
  if (id !== null) {
    const { data: row } = await supabase.from('records').select('category, due_date, meta').eq('id', id).maybeSingle<{ category: string; due_date: string | null; meta: Record<string, unknown> | null }>()
    if (!row || row.category !== 'reminder') return { ok: false, message: 'That reminder no longer exists.' }
    existingMeta = row.meta ?? {}
    existingDate = row.due_date
  }
  const c = cleanValues(form, values, existingMeta)
  if ('error' in c) return { ok: false, message: c.error }
  const { patch, meta } = c

  const who = String(meta.for ?? 'me').trim().toLowerCase()
  if (who !== 'me' && who !== 'all' && !/^[a-z0-9._-]{3,32}$/.test(who)) return { ok: false, message: 'For whom must be "me", "all" or a username.' }
  meta.for = who
  if (meta.link != null && !safeLink(meta.link)) return { ok: false, message: 'The page link must start with "/", like /payroll.' }
  if (!meta.repeat) meta.repeat = 'none'
  // A changed date/time starts a fresh cycle: let the robot announce it again.
  if (id !== null && patch.status === 'sent' && (patch.due_date !== existingDate || meta.time !== existingMeta.time)) patch.status = 'pending'
  if (meta.repeat !== 'monthly') delete meta.anchor_day
  patch.meta = meta

  if (id === null) {
    patch.category = 'reminder'
    patch.amount = 0
    if (!patch.status) patch.status = form.defaultStatus
    const { error } = await supabase.from('records').insert(patch)
    if (error) return { ok: false, message: 'Could not save. Try again.' }
  } else {
    const { error } = await supabase.from('records').update(patch).eq('id', id).eq('category', 'reminder')
    if (error) return { ok: false, message: 'Could not save. Try again.' }
  }
  refresh()
  return { ok: true, message: id === null ? 'Added the reminder.' : 'Saved.' }
}

export async function deleteReminder(id: number): Promise<CalResult> {
  const denied = await guard('reminders')
  if (denied) return denied
  const { data, error } = await supabase.from('records').delete().eq('id', id).eq('category', 'reminder').select('id')
  if (error) return { ok: false, message: 'Could not delete. Try again.' }
  if (!data?.length) return { ok: false, message: 'That reminder no longer exists.' }
  refresh()
  return { ok: true, message: 'Deleted the reminder.' }
}

/**
 * Tick a reminder off. Editors of the Reminders tab may tick any reminder; everyone
 * else (any signed-in staff) only the ones meant for them ('all' or their username).
 * Repeating reminders roll forward to their next date instead of closing.
 */
export async function markReminderDone(id: number): Promise<CalResult> {
  const user = await getCurrentUser()
  if (!user || user.mustChangePassword || user.portalCustomerId) return { ok: false, message: 'Please sign in again.' }
  const { data: row } = await supabase.from('records').select('id, title, status, due_date, meta, category').eq('id', id).maybeSingle<ReminderLike & { category: string }>()
  if (!row || row.category !== 'reminder') return { ok: false, message: 'That reminder no longer exists.' }
  // Without Reminders edit rights you may only tick off reminders addressed to YOU by name;
  // shared 'all' / owner reminders stay open for everyone until someone with edit rights closes them.
  const mineByName = String(row.meta?.for ?? '').trim().toLowerCase() === user.username.toLowerCase()
  if (!can(user, 'reminders', 'edit') && !(mineByName && isForUser(row, user))) return { ok: false, message: 'Only the team lead can tick off this reminder.' }
  const patch = finishPatch({ ...row, meta: row.meta ?? {} }, 'done', user.username)
  // Only change it if nobody else changed it meanwhile (same status + date).
  let q = supabase.from('records').update(patch).eq('id', id).eq('category', 'reminder').eq('status', row.status)
  q = row.due_date ? q.eq('due_date', row.due_date) : q.is('due_date', null)
  const { error } = await q
  if (error) return { ok: false, message: 'Could not save. Try again.' }
  refresh()
  return { ok: true, message: patch.status === 'pending' ? `Done. Next one: ${patch.due_date}.` : 'Marked as done.' }
}

// ============================================================
// GOOGLE
// ============================================================

export async function disconnectGoogleAction(): Promise<CalResult> {
  try {
    await assertAdmin()
  } catch (e) {
    if (e instanceof Forbidden) return { ok: false, message: 'Only an Admin can do this.' }
    throw e
  }
  await disconnectGoogle()
  revalidatePath('/calendar')
  return { ok: true, message: 'Google Calendar is disconnected.' }
}
