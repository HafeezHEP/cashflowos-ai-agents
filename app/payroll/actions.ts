'use server'

import { revalidatePath } from 'next/cache'
import { supabase } from '@/lib/supabase'
import { assertTab, Forbidden } from '@/lib/auth'
import { todayISO, type Rec } from '@/lib/records'
import { computePay, monthLabel } from '@/lib/payroll'

type Result = { ok: boolean; message: string }
const validMonth = (m: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(m)

async function guard(tabs: string[]): Promise<Result | null> {
  try {
    for (const t of tabs) await assertTab(t, 'edit')
    return null
  } catch (e) {
    if (e instanceof Forbidden) return { ok: false, message: `You need edit rights on: ${tabs.join(', ')}.` }
    throw e
  }
}

// Make a draft payslip for every current staff member who doesn't have one this month.
export async function runPayroll(month: string): Promise<Result> {
  const denied = await guard(['payroll'])
  if (denied) return denied
  if (!validMonth(month)) return { ok: false, message: 'Pick a valid month.' }
  const [{ data: staff }, { data: existing }] = await Promise.all([
    supabase.from('records').select('id, title, amount, status, meta').eq('category', 'staff'),
    supabase.from('records').select('meta').eq('category', 'payroll').eq('meta->>month', month),
  ])
  const done = new Set((existing ?? []).map(r => Number(r.meta?.staff_id)))
  const team = (staff ?? []).filter(s => s.status !== 'resigned' && !done.has(s.id))
  if (!team.length) return { ok: true, message: `Everyone already has a payslip for ${monthLabel(month)}.` }
  const rows = team.map(s => {
    const pay = computePay(s.amount)
    return {
      category: 'payroll', title: s.title, status: 'draft', amount: pay.net, due_date: `${month}-28`,
      meta: { month, staff_id: s.id, role: s.meta?.role ?? null, ...pay, ...(s.meta?.sample ? { sample: true } : {}) },
    }
  })
  const { error } = await supabase.from('records').insert(rows)
  if (error) return { ok: false, message: 'Could not create the payslips. Try again.' }
  revalidatePath('/payroll')
  return { ok: true, message: `Made ${rows.length} draft payslips for ${monthLabel(month)}. Check allowances and deductions, then approve & pay.` }
}

// Approve the month: every unpaid payslip → paid, and post two Cash Out rows
// (net salaries; EPF/SOCSO/EIS — employee + employer shares). Once only per payslip.
export async function payPayroll(month: string): Promise<Result> {
  const denied = await guard(['payroll', 'cash-out'])
  if (denied) return denied
  if (!validMonth(month)) return { ok: false, message: 'Pick a valid month.' }
  const today = todayISO()
  // Claim every unpaid payslip in one update so a double click can't pay twice.
  const { data: claimed, error } = await supabase
    .from('records')
    .update({ status: 'paid' })
    .eq('category', 'payroll')
    .eq('meta->>month', month)
    .neq('status', 'paid')
    .select('id, meta')
  if (error) return { ok: false, message: 'Could not update the payslips. Try again.' }
  const slips = (claimed ?? []) as Pick<Rec, 'id' | 'meta'>[]
  if (!slips.length) return { ok: false, message: `Nothing left to pay for ${monthLabel(month)}.` }
  const sum = (k: string) => Math.round(slips.reduce((s, r) => s + Number(r.meta?.[k] || 0), 0) * 100) / 100
  const net = sum('net')
  const statutory = sum('epf_ee') + sum('socso_ee') + sum('eis_ee') + sum('epf_er') + sum('socso_er') + sum('eis_er')
  const sample = slips.every(r => r.meta?.sample) ? { sample: true } : {}
  const label = monthLabel(month)
  const { error: cashErr } = await supabase.from('records').insert([
    { category: 'cash_out', title: `Payroll — net salaries, ${label}`, amount: net, status: 'paid', due_date: today, meta: { category: 'Salary', payroll_month: month, ...sample } },
    { category: 'cash_out', title: `Payroll — EPF, SOCSO & EIS, ${label}`, amount: Math.round(statutory * 100) / 100, status: 'paid', due_date: today, meta: { category: 'Salary', payroll_month: month, ...sample } },
  ])
  if (cashErr) {
    await supabase.from('records').update({ status: 'approved' }).in('id', slips.map(s => s.id))
    return { ok: false, message: 'Could not add it to Cash Out — payslips left as approved. Try again.' }
  }
  await Promise.all(slips.map(s => supabase.from('records').update({ meta: { ...s.meta, paid_on: today } }).eq('id', s.id)))
  for (const p of ['/payroll', '/cash-out', '/']) revalidatePath(p)
  return { ok: true, message: `Paid ${slips.length} payslips for ${label} and added them to Cash Out.` }
}
