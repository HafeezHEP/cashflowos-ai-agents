import '@/app/calendar/_ui/bell.css'
import { supabase, supabaseConfigured } from '@/lib/supabase'
import { can, type SessionUser } from '@/lib/perms'
import { timeLabel, todayMYT } from '@/lib/calendar'
import { isDue, isForUser, safeLink, whenText, type ReminderLike } from '@/lib/reminders'
import BellMenu, { type BellItem } from '@/app/calendar/_ui/BellMenu'

// Top-bar bell: reminders that are due now or overdue for this person, plus today's
// scheduled appointments (for people who can see Appointments). Two small queries.
//   Owner/Admin: reminders for 'me' + 'all'.  Everyone else: 'all' + their username.
export default async function ReminderBell({ user }: { user: SessionUser }) {
  if (!supabaseConfigured || user.portalCustomerId) return null
  const today = todayMYT()
  const seeAppts = can(user, 'appointments', 'view')

  const [remRes, apptRes] = await Promise.all([
    supabase.from('records').select('id, title, status, due_date, meta')
      .eq('category', 'reminder').in('status', ['pending', 'sent']).lte('due_date', today)
      .order('due_date', { ascending: false }).limit(100),
    seeAppts
      ? supabase.from('records').select('id, title, status, due_date, meta')
        .eq('category', 'appointment').eq('status', 'scheduled').eq('due_date', today).limit(30)
      : Promise.resolve({ data: [] as ReminderLike[] }),
  ])

  const now = Date.now()
  const items: BellItem[] = []
  // "Everyone" reminders are for the HEP team. A partner login that sees only its own
  // tab (e.g. Légère Wear only) gets just the reminders addressed to it by name.
  const team = user.isAdmin || can(user, 'dashboard', 'view') || can(user, 'reminders', 'view')
  for (const r of ((remRes.data ?? []) as ReminderLike[])) {
    const rem = { ...r, meta: r.meta ?? {} }
    if (!isForUser(rem, user) || !isDue(rem, now)) continue
    if (!team && String(rem.meta.for ?? '').trim().toLowerCase() === 'all') continue
    items.push({
      key: `r${rem.id}`, kind: 'reminder', id: rem.id, title: rem.title,
      when: (rem.due_date! < today ? 'Overdue · ' : '') + whenText(rem),
      late: rem.due_date! < today,
      href: safeLink(rem.meta.link) ?? '/reminders',
    })
  }
  const appts = ((apptRes.data ?? []) as ReminderLike[])
    .map(a => ({ ...a, meta: a.meta ?? {} }))
    .sort((a, b) => String(a.meta.time ?? '99').localeCompare(String(b.meta.time ?? '99')))
  for (const a of appts) {
    items.push({
      key: `a${a.id}`, kind: 'appointment', id: a.id, title: a.title,
      when: `Today ${timeLabel(a.meta.time) || '(any time)'}${a.meta.location ? ' · ' + String(a.meta.location).slice(0, 40) : ''}`,
      late: false,
      href: '/appointments',
    })
  }
  return <BellMenu items={items} showCalendar={can(user, 'calendar', 'view')} />
}
