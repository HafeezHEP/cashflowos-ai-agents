import 'server-only'
import { asCountry, countryFromIp, COUNTRY_COOKIE, type Country } from './legere'
import { isLegereHost } from '@/app/legere/ctx'

// Small helpers for Légère's API routes.
export const clean = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, max)

export function cookieOf(req: Request, name: string): string | undefined {
  const m = (req.headers.get('cookie') || '').match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'))
  return m ? decodeURIComponent(m[1]) : undefined
}
export const countryOf = (req: Request): Country =>
  asCountry(cookieOf(req, COUNTRY_COOKIE)) ?? countryFromIp(req.headers.get('x-vercel-ip-country')) ?? 'MY'

/** Where to send people back to after paying: the brand's own address, or /legere on another host. */
export function siteBase(req: Request): string {
  const host = (req.headers.get('x-forwarded-host') || req.headers.get('host') || '').toLowerCase()
  const proto = req.headers.get('x-forwarded-proto') || (host.startsWith('localhost') ? 'http' : 'https')
  return `${proto}://${host}${isLegereHost(host) ? '' : '/legere'}`
}

/** Phone in international form for the payment page (+62…, +60…, +65…). */
export function e164(phone: string, country: Country): string {
  const d = phone.replace(/[^\d+]/g, '')
  if (d.startsWith('+')) return d
  const cc = ({ ID: '62', MY: '60', SG: '65', BN: '673', AE: '971', SA: '966' } as Record<string, string>)[country]
  if (!cc) return '+' + d.replace(/^0+/, '')     // rest of the world: we ask for the country code
  if (d.startsWith(cc)) return '+' + d
  return '+' + cc + d.replace(/^0+/, '')
}

export const orderCookie = (ref: string) => `lw_order=${ref}; Path=/; Max-Age=2592000; HttpOnly; SameSite=Lax${process.env.VERCEL ? '; Secure' : ''}`
