'use server'

import { revalidatePath } from 'next/cache'
import { supabase } from '@/lib/supabase'
import { assertTab, Forbidden } from '@/lib/auth'
import { RECORD_FORMS } from '@/lib/record-fields'
import { TAB_DEFS } from '@/lib/perms'
import { computePay } from '@/lib/payroll'

type Result = { ok: boolean; message: string }

// Tabs with their own save path (Google sync, recipient checks): never through the generic save.
const OWN_SAVE = new Set(['appointments', 'reminders'])

const hrefFor = (tab: string) => TAB_DEFS.find(t => t.key === tab)?.href ?? '/'

function refresh(tab: string) {
  revalidatePath(hrefFor(tab))
  revalidatePath('/')
}

// Add or change one row. Only the fields defined for this tab are accepted, and
// an edit may only touch a row that belongs to this tab's category.
export async function saveRecord(tab: string, id: number | null, values: Record<string, unknown>): Promise<Result> {
  const form = RECORD_FORMS[tab]
  if (!form || OWN_SAVE.has(tab)) return { ok: false, message: 'This tab cannot be edited.' }
  try {
    await assertTab(tab, 'edit')
  } catch (e) {
    if (e instanceof Forbidden) return { ok: false, message: "You don't have edit rights on this tab." }
    throw e
  }

  let existingMeta: Record<string, unknown> = {}
  let existingStatus: string | null = null
  if (id !== null) {
    const { data: row } = await supabase.from('records').select('category, status, meta').eq('id', id).maybeSingle<{ category: string; status: string | null; meta: Record<string, unknown> | null }>()
    if (!row || row.category !== form.category) return { ok: false, message: 'That row no longer exists here.' }
    existingMeta = row.meta ?? {}
    existingStatus = row.status
  }

  const patch: Record<string, unknown> = {}
  const meta: Record<string, unknown> = { ...existingMeta }
  for (const f of form.fields) {
    const raw = values?.[f.key]
    let v: unknown = typeof raw === 'string' ? raw.trim() : raw ?? ''
    if (f.required && (v === '' || v === null)) return { ok: false, message: `Please fill in "${f.label}".` }
    if (f.type === 'number') {
      if (v === '' || v === null) v = null
      else {
        const n = Number(v)
        if (!Number.isFinite(n) || n < 0 || n > 1e12) return { ok: false, message: `"${f.label}" must be a number.` }
        v = Math.round(n * 100) / 100
      }
    } else if (f.type === 'date') {
      if (v === '') v = null
      else if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return { ok: false, message: `"${f.label}" must be a date.` }
    } else if (f.type === 'time') {
      if (v === '') v = null
      else if (typeof v !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) return { ok: false, message: `"${f.label}" must be a time like 09:30.` }
    } else if (f.type === 'select') {
      if (v === '' && f.key === 'status') v = form.defaultStatus
      if (typeof v !== 'string' || v.length > 40) return { ok: false, message: `Pick a "${f.label}".` }
      // Fixed lists (business, stage…) only accept their own values; '' clears an optional pick.
      // Status must be one of its options too (an old value kept unchanged is fine).
      if (f.options && !f.options.includes(v) && !(f.key === 'status' && v === existingStatus)) return { ok: false, message: `Pick a "${f.label}".` }
      if (v === '') v = null
    } else {
      v = String(v ?? '').slice(0, f.type === 'textarea' ? 2000 : 200)
      if (v === '' && !f.required) v = null
    }

    if (f.key.startsWith('meta.')) {
      const k = f.key.slice(5)
      if (v === null) delete meta[k]
      else meta[k] = v
    } else if (f.key === 'amount') {
      patch.amount = v ?? 0
    } else {
      patch[f.key] = v
    }
  }
  // Worked-out fields: a PO's total = qty × unit cost; a payslip's statutory
  // deductions and net pay come from lib/payroll.ts (net pay is the row amount).
  if (tab === 'purchase-orders') {
    patch.amount = Math.round(Number(meta.qty || 0) * Number(meta.unit_cost || 0) * 100) / 100
  }
  if (tab === 'payroll') {
    if (!/^\d{4}-\d{2}$/.test(String(meta.month || ''))) return { ok: false, message: 'Month must look like 2026-12.' }
    const pay = computePay(meta.basic, meta.allowance, meta.other_deductions)
    Object.assign(meta, pay)
    patch.amount = pay.net
  }
  patch.meta = meta

  if (id === null) {
    patch.category = form.category
    if (!patch.status) patch.status = form.defaultStatus
    const { error } = await supabase.from('records').insert(patch)
    if (error) return { ok: false, message: 'Could not save. Try again.' }
    refresh(tab)
    return { ok: true, message: `Added the ${form.noun}.` }
  }
  const { error } = await supabase.from('records').update(patch).eq('id', id).eq('category', form.category)
  if (error) return { ok: false, message: 'Could not save. Try again.' }
  refresh(tab)
  return { ok: true, message: 'Saved.' }
}

export async function deleteRecord(tab: string, id: number): Promise<Result> {
  const form = RECORD_FORMS[tab]
  if (!form || OWN_SAVE.has(tab)) return { ok: false, message: 'This tab cannot be edited.' }
  try {
    await assertTab(tab, 'edit')
  } catch (e) {
    if (e instanceof Forbidden) return { ok: false, message: "You don't have edit rights on this tab." }
    throw e
  }
  const { data, error } = await supabase.from('records').delete().eq('id', id).eq('category', form.category).select('id')
  if (error) return { ok: false, message: 'Could not delete. Try again.' }
  if (!data?.length) return { ok: false, message: 'That row no longer exists here.' }
  refresh(tab)
  return { ok: true, message: `Deleted the ${form.noun}.` }
}
