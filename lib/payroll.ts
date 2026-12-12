// Malaysian payroll maths (ESTIMATE — confirm the exact tables with your accountant).
//  • EPF: employee 11%; employer 13% when wages ≤ RM5,000, else 12%.
//  • SOCSO: employee 0.5%, employer 1.75%, on wages capped at RM6,000.
//  • EIS: employee 0.2%, employer 0.2%, on wages capped at RM6,000.
// The official tables use wage bands, so real figures can differ by a few ringgit.
const r2 = (n: number) => Math.round(n * 100) / 100

export type Pay = {
  basic: number; allowance: number; gross: number; other_deductions: number
  epf_ee: number; socso_ee: number; eis_ee: number
  epf_er: number; socso_er: number; eis_er: number
  net: number; employer_cost: number
}

export function computePay(basicIn: unknown, allowanceIn?: unknown, otherIn?: unknown): Pay {
  const basic = Math.max(0, Number(basicIn) || 0)
  const allowance = Math.max(0, Number(allowanceIn) || 0)
  const other_deductions = Math.max(0, Number(otherIn) || 0)
  const gross = basic + allowance
  const capped = Math.min(gross, 6000)
  const epf_ee = r2(gross * 0.11)
  const epf_er = r2(gross * (gross <= 5000 ? 0.13 : 0.12))
  const socso_ee = r2(capped * 0.005)
  const socso_er = r2(capped * 0.0175)
  const eis_ee = r2(capped * 0.002)
  const eis_er = r2(capped * 0.002)
  const net = r2(gross - epf_ee - socso_ee - eis_ee - other_deductions)
  const employer_cost = r2(gross + epf_er + socso_er + eis_er)
  return { basic, allowance, gross: r2(gross), other_deductions, epf_ee, socso_ee, eis_ee, epf_er, socso_er, eis_er, net, employer_cost }
}

export const monthLabel = (ym: string) =>
  new Date(ym + '-01T00:00:00Z').toLocaleString('en-MY', { month: 'long', year: 'numeric', timeZone: 'UTC' })
