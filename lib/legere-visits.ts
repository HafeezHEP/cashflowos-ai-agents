// Where a visit to Légère Wear came from. Only this label is ever saved: no name, IP address or full link.
export const FROM = ['instagram', 'facebook', 'tiktok', 'whatsapp', 'google', 'email', 'other', 'direct'] as const
export type From = (typeof FROM)[number]
export const FROM_LABEL: Record<From, string> = {
  instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', whatsapp: 'WhatsApp', google: 'Google', email: 'Email', other: 'Other website', direct: 'Direct or unknown',
}
export const asFrom = (v: unknown): From | null => FROM.find(f => f === v) ?? null

// The com.… names are Android apps (android-app://com.whatsapp/).
const SITES: [From, RegExp][] = [
  ['instagram', /(^|\.)instagram\.com$|^com\.instagram\./], ['facebook', /(^|\.)(facebook\.com|fb\.me)$|^com\.facebook\./], ['tiktok', /(^|\.)tiktok\.com$|^com\.(zhiliaoapp\.musically|ss\.android\.ugc)/],
  ['whatsapp', /(^|\.)(whatsapp\.com|wa\.me)$|^com\.whatsapp(\.|$)/], ['email', /^mail\.google\.com$|^com\.google\.android\.gm$/], ['google', /(^|\.)google\.[a-z.]+$/],
]
const APPS: [From, RegExp][] = [['instagram', /Instagram/], ['facebook', /FBAN|FBAV/], ['tiktok', /TikTok|musical_ly|Bytedance/i]]

// Instagram and Facebook add their own short tags to links.
const TAGS: Record<string, From> = { ig: 'instagram', fb: 'facebook' }

/** A ?utm_source= we know wins, then the site that linked here, then the app whose built-in browser is open. */
export function fromOf(utm: string | null, referrer: string, ua: string, ownHost: string): From {
  const tag = utm?.trim().toLowerCase() ?? ''
  const known = TAGS[tag] ?? asFrom(tag)
  if (known) return known
  let host = ''
  try { host = new URL(referrer).hostname.toLowerCase() } catch { /* no referrer */ }
  if (host && host !== ownHost) return SITES.find(([, re]) => re.test(host))?.[0] ?? 'other'
  return APPS.find(([, re]) => re.test(ua))?.[0] ?? (tag ? 'other' : 'direct')
}
