'use server'

import { revalidatePath } from 'next/cache'
import { supabase } from '@/lib/supabase'
import { assertAdmin, assertTab, Forbidden } from '@/lib/auth'
import { addDays, addMonths, isISODate, todayMYT } from '@/lib/calendar'
import {
  FUND_TYPES, LICENCE_REMINDER_DAYS, LICENCE_STATUSES, TXN_TYPES,
  isWaiting, round2, workOutCommission, type HoldingInput,
} from '@/lib/unit-trust'

// The Unit Trust tab's own saves. Every action re-checks edit rights on 'unit-trust'
// on the server. The generic Add/Edit (app/_actions/records.ts) is not used here,
// because a sale also creates a customer, a Cash In commission row and reminders.

type Result = { ok: boolean; message: string; id?: number }
type Row = { id: number; title: string; status: string; amount: number; category: string; due_date: string | null; notes: string | null; meta: Record<string, any> }

const BIZ = 'unit_trust'
/** Commission usually lands some weeks after a sale; the Cash In row expects it this many days later. */
const COMMISSION_DUE_DAYS = 30

async function allowed(): Promise<boolean> {
  try {
    await assertTab('unit-trust', 'edit')
    return true
  } catch (e) {
    if (e instanceof Forbidden) return false
    throw e
  }
}
const NO_RIGHTS: Result = { ok: false, message: "You don't have edit rights on Unit Trust." }

async function load(id: unknown, category: string): Promise<Row | null> {
  const n = Number(id)
  if (!Number.isInteger(n) || n <= 0) return null
  const { data } = await supabase.from('records').select('*').eq('id', n).eq('category', category).maybeSingle()
  return data ? ({ ...data, meta: data.meta ?? {} } as Row) : null
}

const text = (v: unknown, max = 200) => String(v ?? '').trim().slice(0, max)
const numIn = (v: unknown, min: number, max: number): number | null => {
  const n = Number(v)
  return Number.isFinite(n) && n >= min && n <= max ? n : null
}

function refresh() {
  revalidatePath('/unit-trust')
  revalidatePath('/cash-in')
  revalidatePath('/customers')
  revalidatePath('/customers/[id]', 'page')
  revalidatePath('/reminders')
  revalidatePath('/')
}

// ── settings row (category 'setting', title 'unit_trust') ─────────────────────

const SETTINGS_BUSY = 'Could not save the Unit Trust settings just now. Try again.'

/**
 * Merge a change into the settings row (creates it the first time). Throws SETTINGS_BUSY
 * when the row can't be read (never risk a second row) or the write fails — e.g. two
 * saves at once hitting the unique (category, title) index on setting rows.
 */
async function patchSettings(patch: Record<string, unknown>) {
  const { data, error } = await supabase.from('records').select('id, meta').eq('category', 'setting').eq('title', 'unit_trust').maybeSingle()
  if (error) throw new Error(SETTINGS_BUSY)
  const meta = { ...((data?.meta ?? {}) as Record<string, unknown>), ...patch }
  const w = data
    ? await supabase.from('records').update({ meta }).eq('id', data.id)
    : await supabase.from('records').insert({ category: 'setting', title: 'unit_trust', status: 'active', amount: 0, meta })
  if (w.error) throw new Error(SETTINGS_BUSY)
}

/** Admin only: the yearly CPD points target. */
export async function saveCpdTarget(target: number): Promise<Result> {
  try {
    await assertAdmin()
  } catch (e) {
    if (e instanceof Forbidden) return { ok: false, message: 'Only an Admin can change the CPD target.' }
    throw e
  }
  const n = numIn(target, 0, 1000)
  if (n === null) return { ok: false, message: 'Type a number of points, e.g. 10.' }
  try {
    await patchSettings({ cpd_target: n })
  } catch {
    return { ok: false, message: SETTINGS_BUSY }
  }
  refresh()
  return { ok: true, message: `CPD target set to ${n} points.` }
}

// ── holdings (a sale, top-up, switch or redeem) ───────────────────────────────

/** Find or make the customer record for this client. Returns its id and name. */
async function resolveCustomer(customerId: number | null | undefined, name: string, sample: boolean): Promise<{ id: number; name: string } | { error: string }> {
  if (customerId) {
    const c = await load(customerId, 'customer')
    if (!c) return { error: 'That customer no longer exists. Pick another or type the name.' }
    return { id: c.id, name: c.title }
  }
  if (!name) return { error: 'Pick a client or type their name.' }
  // Same name already a customer? Link to them instead of making a twin.
  const { data: same } = await supabase.from('records').select('id, title').eq('category', 'customer').ilike('title', name.replace(/[%_\\]/g, '\\$&')).limit(1)
  if (same?.[0]) return { id: same[0].id as number, name: String(same[0].title) }
  const meta: Record<string, unknown> = { business: BIZ, since: todayMYT() }
  if (sample) meta.sample = true
  const { data, error } = await supabase
    .from('records')
    .insert({ category: 'customer', title: name, status: 'active', amount: 0, meta })
    .select('id')
    .single()
  if (error || !data) return { error: 'Could not add the new client to Customers. Try again.' }
  return { id: data.id as number, name }
}

/** Save a holding and keep its Cash In commission row in step. */
export async function saveHolding(input: HoldingInput): Promise<Result> {
  if (!(await allowed())) return NO_RIGHTS

  const existing = input.id ? await load(input.id, 'holding') : null
  if (input.id && !existing) return { ok: false, message: 'That record no longer exists.' }

  const fund = text(input.fund, 120)
  const fundType = text(input.fundType, 40)
  const txn = (TXN_TYPES as readonly string[]).includes(input.txn) ? input.txn : 'initial'
  const amount = numIn(input.amount, 0.01, 1e10)
  const date = isISODate(input.date) ? input.date : ''
  const salesCharge = numIn(input.salesCharge, 0, 100)
  const share = numIn(input.share, 0, 100)
  if (!fund) return { ok: false, message: 'Type the fund name.' }
  if (fundType && !(FUND_TYPES as readonly string[]).includes(fundType)) return { ok: false, message: 'Pick a fund type from the list.' }
  if (amount === null) return { ok: false, message: 'Type the amount in RM (more than 0).' }
  if (!date) return { ok: false, message: 'Pick the transaction date.' }
  if (salesCharge === null) return { ok: false, message: 'Sales charge must be between 0 and 100%.' }
  if (share === null) return { ok: false, message: 'Your share must be between 0 and 100%.' }

  // Commission: worked out, unless typed by hand. A redeem never earns any.
  let commission = workOutCommission(amount, salesCharge, share, txn)
  const manual = txn !== 'redeem' && input.commissionManual === true
  if (manual) {
    const typed = numIn(input.commission, 0, 1e9)
    if (typed === null) return { ok: false, message: 'Commission must be 0 or more.' }
    commission = round2(typed)
  }
  const reviewDate = isISODate(input.reviewDate) ? input.reviewDate : addMonths(date, 12)

  const sample = existing?.meta?.sample === true
  const who = await resolveCustomer(input.customerId, text(input.clientName, 120), sample)
  if ('error' in who) return { ok: false, message: who.error }

  const meta: Record<string, any> = {
    ...(existing?.meta ?? {}),
    business: BIZ,
    customer_id: who.id,
    fund,
    fund_type: fundType,
    txn,
    sales_charge_pct: salesCharge,
    share_pct: share,
    commission,
    commission_manual: manual,
    review_date: reviewDate,
  }
  const row = {
    category: 'holding',
    title: who.name,
    status: existing?.status || 'active',
    amount: round2(amount),
    due_date: date,
    notes: text(input.notes, 2000) || null,
    meta,
  }

  let id = existing?.id
  if (existing) {
    const { error } = await supabase.from('records').update(row).eq('id', existing.id).eq('category', 'holding')
    if (error) return { ok: false, message: 'Could not save. Try again.' }
  } else {
    const { data, error } = await supabase.from('records').insert(row).select('id').single()
    if (error || !data) return { ok: false, message: 'Could not save. Try again.' }
    id = data.id as number
  }

  // ── keep the linked Cash In commission row in step ──
  let note = ''
  const cash = meta.cash_in_id ? await load(meta.cash_in_id, 'cash_in') : null
  const cashTitle = `Commission — ${who.name} (${fund})`
  let cashId: number | null = cash?.id ?? null
  // Only (re)create a commission row for a new holding, or when the commission amount
  // really changed. If the linked row was deleted by hand and the amount is the same,
  // respect that: remember it was removed and don't bring it back on an unrelated edit.
  const prevCommission = round2(Number(existing?.meta?.commission) || 0)
  const commissionChanged = !existing || prevCommission !== commission
  let removed = meta.commission_removed === true
  if (commission > 0) {
    if (!cash && !commissionChanged) {
      if (meta.cash_in_id) removed = true
      if (removed) note = ' (Its Cash In commission was removed earlier, so none was added.)'
    } else if (!cash) {
      removed = false
      const cashMeta: Record<string, unknown> = { business: BIZ, holding_id: id, customer: who.name, customer_id: who.id, source: 'unit_trust' }
      if (sample) cashMeta.sample = true
      const { data } = await supabase
        .from('records')
        .insert({ category: 'cash_in', title: cashTitle, amount: commission, status: 'waiting', due_date: addDays(date, COMMISSION_DUE_DAYS), meta: cashMeta })
        .select('id')
        .single()
      cashId = (data?.id as number | undefined) ?? null
      note = cashId ? ` Commission of RM ${commission.toFixed(2)} added to Cash In as waiting.` : ' (Could not add the commission to Cash In.)'
    } else if (isWaiting(cash.status)) {
      await supabase
        .from('records')
        .update({ title: cashTitle, amount: commission, due_date: addDays(date, COMMISSION_DUE_DAYS), meta: { ...cash.meta, customer: who.name, customer_id: who.id } })
        .eq('id', cash.id)
      note = ' Cash In commission updated.'
    } else {
      note = ' The commission was already received, so Cash In was not changed.'
    }
  } else if (cash) {
    if (isWaiting(cash.status)) {
      await supabase.from('records').delete().eq('id', cash.id).eq('category', 'cash_in')
      cashId = null
      note = ' No commission now, so the waiting Cash In row was removed.'
    } else {
      note = ' The commission was already received, so Cash In was not changed.'
    }
  }
  if ((meta.cash_in_id ?? null) !== cashId || (meta.commission_removed === true) !== removed) {
    const next = { ...meta }
    if (cashId) next.cash_in_id = cashId
    else delete next.cash_in_id
    if (removed) next.commission_removed = true
    else delete next.commission_removed
    await supabase.from('records').update({ meta: next }).eq('id', id!)
  }

  // Remember the rates for next time.
  // A failure here only means the rates aren't remembered; the sale itself is saved.
  if (txn !== 'redeem') await patchSettings({ default_sales_charge: salesCharge, default_share: share }).catch(() => undefined)

  refresh()
  return { ok: true, message: `Saved.${note}`, id }
}

/** Delete a holding: a waiting commission goes too; a received one stays in Cash In with a note. */
export async function deleteHolding(id: number): Promise<Result> {
  if (!(await allowed())) return NO_RIGHTS
  const h = await load(id, 'holding')
  if (!h) return { ok: false, message: 'That record no longer exists.' }
  let note = ''
  const cash = h.meta?.cash_in_id ? await load(h.meta.cash_in_id, 'cash_in') : null
  if (cash) {
    if (isWaiting(cash.status)) {
      await supabase.from('records').delete().eq('id', cash.id).eq('category', 'cash_in')
      note = ' Its waiting commission was removed from Cash In.'
    } else {
      const line = `Holding (${h.meta?.fund ?? 'fund'}, ${h.due_date ?? ''}) was deleted on ${todayMYT()}.`
      await supabase
        .from('records')
        .update({ notes: cash.notes ? `${cash.notes}\n${line}` : line, meta: { ...cash.meta, holding_id: null } })
        .eq('id', cash.id)
      note = ' Its commission was already received, so it stays in Cash In with a note.'
    }
  }
  const { error } = await supabase.from('records').delete().eq('id', h.id).eq('category', 'holding')
  if (error) return { ok: false, message: 'Could not delete. Try again.' }
  refresh()
  return { ok: true, message: `Deleted.${note}` }
}

/** "Mark received": the linked Cash In commission row becomes paid. */
export async function markCommissionReceived(cashInId: number): Promise<Result> {
  if (!(await allowed())) return NO_RIGHTS
  const cash = await load(cashInId, 'cash_in')
  if (!cash || cash.meta?.business !== BIZ || !cash.meta?.holding_id) return { ok: false, message: 'That commission no longer exists.' }
  if (!isWaiting(cash.status)) return { ok: true, message: 'Already marked as received.' }
  const { error } = await supabase
    .from('records')
    .update({ status: 'paid', meta: { ...cash.meta, received_on: todayMYT() } })
    .eq('id', cash.id)
  if (error) return { ok: false, message: 'Could not update. Try again.' }
  refresh()
  return { ok: true, message: 'Marked as received.' }
}

// ── licences (with automatic renewal reminders) ───────────────────────────────

export type LicenceInput = { id?: number; title: string; number: string; body: string; expiry: string; status: string; notes: string }

async function deleteReminders(ids: unknown) {
  const list = (Array.isArray(ids) ? ids : []).map(Number).filter(n => Number.isInteger(n) && n > 0)
  if (list.length) await supabase.from('records').delete().in('id', list).eq('category', 'reminder')
}

export async function saveLicence(input: LicenceInput): Promise<Result> {
  if (!(await allowed())) return NO_RIGHTS
  const existing = input.id ? await load(input.id, 'licence') : null
  if (input.id && !existing) return { ok: false, message: 'That licence no longer exists.' }
  const title = text(input.title, 120)
  const expiry = isISODate(input.expiry) ? input.expiry : ''
  const status = (LICENCE_STATUSES as readonly string[]).includes(input.status) ? input.status : 'active'
  if (!title) return { ok: false, message: 'Type the licence name, e.g. "UTS Consultant licence".' }
  if (!expiry) return { ok: false, message: 'Pick the expiry date.' }

  const meta: Record<string, any> = { ...(existing?.meta ?? {}), number: text(input.number, 60), body: text(input.body, 60) }
  const row = { category: 'licence', title, status, amount: 0, due_date: expiry, notes: text(input.notes, 2000) || null, meta }
  let id = existing?.id
  if (existing) {
    const { error } = await supabase.from('records').update(row).eq('id', existing.id).eq('category', 'licence')
    if (error) return { ok: false, message: 'Could not save. Try again.' }
  } else {
    const { data, error } = await supabase.from('records').insert(row).select('id').single()
    if (error || !data) return { ok: false, message: 'Could not save. Try again.' }
    id = data.id as number
  }

  // Replace (never duplicate) the renewal reminders: 60, 30 and 7 days before expiry,
  // 09:00, for the owner. Dates already in the past are skipped.
  await deleteReminders(meta.reminder_ids)
  const today = todayMYT()
  const reminderIds: number[] = []
  for (const days of LICENCE_REMINDER_DAYS) {
    const on = addDays(expiry, -days)
    if (on < today) continue
    const rMeta: Record<string, unknown> = { for: 'me', time: '09:00', repeat: 'none', link: '/unit-trust', licence_id: id }
    if (meta.sample) rMeta.sample = true
    const { data } = await supabase
      .from('records')
      .insert({ category: 'reminder', title: `Renew ${title} — expires ${expiry} (${days} days left)`, status: 'pending', amount: 0, due_date: on, meta: rMeta })
      .select('id')
      .single()
    if (data?.id) reminderIds.push(data.id as number)
  }
  await supabase.from('records').update({ meta: { ...meta, reminder_ids: reminderIds } }).eq('id', id!)

  refresh()
  const n = reminderIds.length
  return { ok: true, message: n ? `Saved. ${n} renewal reminder${n === 1 ? '' : 's'} set.` : 'Saved. No reminders set (the dates have passed).', id }
}

export async function deleteLicence(id: number): Promise<Result> {
  if (!(await allowed())) return NO_RIGHTS
  const l = await load(id, 'licence')
  if (!l) return { ok: false, message: 'That licence no longer exists.' }
  await deleteReminders(l.meta?.reminder_ids)
  const { error } = await supabase.from('records').delete().eq('id', l.id).eq('category', 'licence')
  if (error) return { ok: false, message: 'Could not delete. Try again.' }
  refresh()
  return { ok: true, message: 'Deleted, with its reminders.' }
}

// ── CPD log ───────────────────────────────────────────────────────────────────

export type CpdInput = { id?: number; title: string; date: string; points: number; provider: string; notes: string }

export async function saveCpd(input: CpdInput): Promise<Result> {
  if (!(await allowed())) return NO_RIGHTS
  const existing = input.id ? await load(input.id, 'cpd') : null
  if (input.id && !existing) return { ok: false, message: 'That entry no longer exists.' }
  const title = text(input.title, 160)
  const date = isISODate(input.date) ? input.date : ''
  const points = numIn(input.points, 0, 1000)
  if (!title) return { ok: false, message: 'Type the course or talk name.' }
  if (!date) return { ok: false, message: 'Pick the date you attended.' }
  if (points === null) return { ok: false, message: 'Type the CPD points (0 or more).' }
  const meta = { ...(existing?.meta ?? {}), points, provider: text(input.provider, 120), year: date.slice(0, 4) }
  const row = { category: 'cpd', title, status: 'done', amount: 0, due_date: date, notes: text(input.notes, 2000) || null, meta }
  const q = existing
    ? await supabase.from('records').update(row).eq('id', existing.id).eq('category', 'cpd')
    : await supabase.from('records').insert(row)
  if (q.error) return { ok: false, message: 'Could not save. Try again.' }
  refresh()
  return { ok: true, message: 'Saved.' }
}

export async function deleteCpd(id: number): Promise<Result> {
  if (!(await allowed())) return NO_RIGHTS
  const c = await load(id, 'cpd')
  if (!c) return { ok: false, message: 'That entry no longer exists.' }
  const { error } = await supabase.from('records').delete().eq('id', c.id).eq('category', 'cpd')
  if (error) return { ok: false, message: 'Could not delete. Try again.' }
  refresh()
  return { ok: true, message: 'Deleted.' }
}
