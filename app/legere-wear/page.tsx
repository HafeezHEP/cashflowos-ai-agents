import Link from 'next/link'
import { requireTab } from '@/lib/auth'
import { can } from '@/lib/perms'
import Stat from '@/app/_components/Stat'
import { lwRates } from '@/lib/legere-rates'
import { PRE_LAUNCH, COLOURS, COUNTRY_LIST, FLAG, myrFromIdr, OFFERS, SLOTS, bookableDates, fmtIDR, fmtMYR, wibToday, type Country } from '@/lib/legere'
import { lwBookings, lwOrders, lwProducts, lwVisits, lwWaitlist } from '@/lib/legere-admin'
import { asFrom, FROM, FROM_LABEL } from '@/lib/legere-visits'
import { payAccount, xenditReady, xenditTestMode } from '@/lib/xendit'
import { lwAllReviews } from '@/lib/legere-reviews'
import { CopyEmails, LwLaunchEmails, LwReviewActions, LwBookingActions, LwOrderActions, LwProductEditor, type EditLw } from './LegereAdmin'
import '../online-shop/online-shop.css'
import './legere-admin.css'

export const dynamic = 'force-dynamic'

const VIEWS = [['orders', 'Orders'], ['products', 'Products & stock'], ['studio', 'Studio'], ['waitlist', 'Waitlist'], ['visitors', 'Visitors'], ['reviews', 'Reviews']] as const
type View = (typeof VIEWS)[number][0]
const money = (n: number, cur: string) => (cur === 'IDR' ? fmtIDR(n) : fmtMYR(n))
const when = (iso: string) => new Date(iso).toLocaleString('en-MY', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kuala_Lumpur' })
const day = (d: string) => new Date(d + 'T00:00:00+07:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta' })
const ORDER_LABEL: Record<string, string> = { pending: 'Not paid yet', paid: 'Paid · to pack', packed: 'Packed', shipped: 'Shipped', delivered: 'Delivered', expired: 'Expired', cancelled: 'Cancelled' }
const BOOK_LABEL: Record<string, string> = { requested: 'Request · not paid', pending: 'Paying…', paid: 'Paid', expired: 'Expired', cancelled: 'Cancelled' }
const OFFER_LABEL: Record<string, string> = { dropin: 'Drop-in', pack5: '5-class pack', pack10: '10-class pack', monthly: 'Monthly', ringan: 'Ruang Ringan' }
const pillFor = (s: string) => ({ paid: 'pending', packed: 'open', shipped: 'scheduled', delivered: 'paid', requested: 'pending', pending: 'draft' } as Record<string, string>)[s] || s

export default async function LegereWear({ searchParams }: { searchParams: Promise<{ v?: string; s?: string }> }) {
  const user = await requireTab('legere')
  const canEdit = can(user, 'legere', 'edit')
  const sp = await searchParams
  const view: View = (VIEWS.map(v => v[0]) as string[]).includes(sp.v || '') ? (sp.v as View) : 'orders'
  const side = sp.s === 'id' || sp.s === 'my' ? sp.s : 'all'
  const [orders, bookings, products, waitlist, rates, reviews, visits] = await Promise.all([lwOrders(), lwBookings(), lwProducts(), lwWaitlist(), lwRates(), lwAllReviews(), lwVisits()])

  const since = Date.now() - 30 * 86_400_000
  const sold = ['paid', 'packed', 'shipped', 'delivered']
  const rm = (o: { amount: number; meta: Record<string, any> }) => (o.meta.charge ? Number(o.meta.charge.amount) : o.meta.currency === 'IDR' ? myrFromIdr(o.amount, rates) : o.amount)
  const sales30 = [...orders, ...bookings].filter(o => sold.includes(o.status) && Date.parse(o.meta.paid_at || o.created) >= since)
  const toShip = orders.filter(o => o.status === 'paid' || o.status === 'packed')
  const today = wibToday()
  const upcoming = bookings.filter(b => ['requested', 'pending', 'paid'].includes(b.status) && (!b.meta.date || b.meta.date >= today))
  const href = (v: string, s = side) => `/legere-wear?v=${v}${s !== 'all' ? `&s=${s}` : ''}`

  return (
    <>
      <div className="ph-row">
        <h1 className="ph">Légère Wear</h1>
        <div className="btnrow">
          <a className="btn ghost" href="/legere" target="_blank" rel="noreferrer">Open website ↗</a>
          {canEdit && view === 'products' && <LwProductEditor />}
        </div>
      </div>
      <p className="cap">Women&apos;s sportswear and the studio in Pematangsiantar. Orders from Indonesia are paid to Afrilla&apos;s Xendit and shipped from Indonesia; Malaysia and all other countries are paid to your Xendit and shipped from Malaysia.</p>

      {(['id', 'my'] as const).some(s => !xenditReady(s) || xenditTestMode(s)) && (
        <div className="os-warn">
          {(['id', 'my'] as const).map(s => !xenditReady(s) && payAccount(s) !== s && xenditReady('my')
            ? <p key={s}>💳 <strong>🇮🇩 Indonesia pays by card through your Malaysian Xendit</strong>, charged in RM, until Afrilla&apos;s Xendit is added. Studio bookings come in as requests you confirm on WhatsApp.</p>
            : !xenditReady(s)
            ? <p key={s}>💳 <strong>{s === 'id' ? '🇮🇩 Indonesia' : '🇲🇾 Malaysia'} payments are not switched on yet</strong> — the Xendit keys still need to be added. {s === 'id' ? 'Studio bookings come in as requests you confirm on WhatsApp.' : 'Buyers can browse but not pay.'}</p>
            : xenditTestMode(s) ? <p key={s}>🧪 {s === 'id' ? '🇮🇩 Indonesia' : '🇲🇾 Malaysia'} Xendit is in <strong>test mode</strong>: no real money moves.</p> : null)}
        </div>
      )}

      <div className="grid">
        <Stat label="Orders to pack & ship" value={toShip.length} yes={toShip.length > 0} href={href('orders')} />
        <Stat label="Sales (30 days, in RM)" value={fmtMYR(Math.round(sales30.reduce((a, o) => a + rm(o), 0)))} />
        <Stat label="Upcoming studio bookings" value={upcoming.length} href={href('studio')} />
        <Stat label="Waitlist" value={waitlist.filter(w => w.status !== 'won').length} href={href('waitlist')} />
      </div>

      <nav className="lwa-tabs" aria-label="Légère sections">
        {VIEWS.map(([k, l]) => <Link key={k} href={href(k)} aria-current={view === k ? 'page' : undefined}>{l}{k === 'reviews' && reviews.some(r => r.status === 'pending') ? ` (${reviews.filter(r => r.status === 'pending').length})` : ''}</Link>)}
      </nav>

      {view === 'orders' && <>
        <div className="lwa-filter">
          {([['all', 'All'], ['id', '🇮🇩 Ships from Indonesia'], ['my', '🇲🇾 Ships from Malaysia']] as const).map(([k, l]) =>
            <Link key={k} href={href('orders', k)} aria-current={side === k ? 'page' : undefined}>{l}</Link>)}
        </div>
        {(() => {
          const list = orders.filter(o => side === 'all' || o.meta.side === side).filter(o => o.status !== 'pending' || Date.parse(o.created) > Date.now() - 86_400_000)
          return list.length ? (
            <div style={{ overflowX: 'auto' }}>
              <table className="tbl lwa-orders">
                <thead><tr><th>When</th><th>Order</th><th>Buyer</th><th>Items</th><th>Total</th><th>Ship to</th><th>Status</th><th /></tr></thead>
                <tbody>{list.map(o => {
                  const m = o.meta, a = m.address || {}
                  return (
                    <tr key={o.id}>
                      <td className="nowrap">{when(o.created)}</td>
                      <td className="nowrap small">{FLAG[m.country as Country] || ''} {m.ref}</td>
                      <td>{o.title}<br /><span className="muted small">{m.email}<br />{m.phone}</span></td>
                      <td className="small lwa-items">{(m.lines || []).map((l: any, i: number) => <div key={i}>{l.qty} × {l.name}{l.opt ? ` · ${l.opt.en}` : <>{l.colour ? ` · ${COLOURS[l.colour]?.name.en || l.colour}` : ''}{l.size ? ` · ${l.size}` : ''}</>}</div>)}{m.free_tote && <div>+ free tote</div>}</td>
                      <td className="nowrap">{money(o.amount, m.currency)}<br /><span className="muted small">ship {m.shipping ? money(m.shipping, m.currency) : 'free'}{m.charge && <><br />card paid {fmtMYR(m.charge.amount)}</>}</span></td>
                      <td className="small">{[a.line1, a.line2, a.postcode, a.city, a.state].filter(Boolean).join(', ')}</td>
                      <td><span className={`pill ${pillFor(o.status)}`}>{ORDER_LABEL[o.status] || o.status}</span>{m.tracking && <div className="small muted">{m.courier ? m.courier + ' · ' : ''}{m.tracking}</div>}</td>
                      <td><LwOrderActions id={o.id} status={o.status} canEdit={canEdit} /></td>
                    </tr>
                  )
                })}</tbody>
              </table>
            </div>
          ) : <p className="empty">No orders yet. They show here as soon as someone pays on the website.</p>
        })()}
      </>}

      {view === 'products' && (products.length ? (
        <div className="os-grid">
          {products.map(p => {
            const sum = (s: Record<string, number>) => Object.values(s).reduce((a, n) => a + (Number(n) || 0), 0)
            const edit: EditLw = { id: p.id, name: p.name, desc: p.desc, kind: p.kind, shape: p.shape, colours: p.colours, sizes: p.sizes, idr: p.idr, myr: p.myr, live: p.status === 'live', comingSoon: p.comingSoon, featured: p.featured, sample: p.sample, image: p.image ?? null, stock: p.stock, bundle: !!(p.bundle || p.mix) }
            return (
              <div key={p.id} className="os-card">
                {p.image
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img className="os-cover" src={p.image} alt="" />
                  : <div className="os-cover lwa-cover" style={{ background: COLOURS[p.colours[0]]?.hex || '#8FA998' }}><span>{p.name.en}</span></div>}
                <div className="os-body">
                  <div className="os-tags">
                    <span className={`pill ${p.status === 'live' ? (p.comingSoon ? 'pending' : 'paid') : 'draft'}`}>{p.status !== 'live' ? 'Hidden' : p.comingSoon ? 'Coming soon' : 'On sale'}</span>
                    {p.featured && <span className="pill">★ Home page</span>}
                    {p.sample && <span className="pill">Sample</span>}
                  </div>
                  <strong className="os-title">{p.name.en}</strong>
                  <span className="os-price">{fmtIDR(p.idr)} · {fmtMYR(p.myr)}</span>
                  <span className="lwa-dots">{p.colours.map(c => <i key={c} title={COLOURS[c]?.name.en} style={{ background: COLOURS[c]?.hex }} />)} <span className="muted small">{p.sizes.join(' ') || 'One size'}</span></span>
                  <span className="muted small">{p.bundle || p.mix ? 'Stock: uses its items’ own stock' : <>Stock: 🇮🇩 {sum(p.stock.id)} · 🇲🇾 {sum(p.stock.my)}</>}</span>
                  <div className="os-actions">
                    {canEdit && <LwProductEditor product={edit} />}
                    {p.status === 'live' && <a className="linkbtn" href={`/legere/shop/${p.slug}`} target="_blank" rel="noreferrer">View ↗</a>}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      ) : <p className="empty">No products yet. Click <strong>Add product</strong>.</p>)}

      {view === 'studio' && (() => {
        const dates = bookableDates()
        const live = bookings.filter(b => ['requested', 'pending', 'paid'].includes(b.status))
        const at = (d: string, s: string) => live.filter(b => b.meta.date === d && b.meta.slot === s)
        return <>
          <h2 className="os-h">Next two weeks <span className="muted small">(times in WIB · 2 mats Ruang Gerak, 1 place Ruang Ringan)</span></h2>
          <div style={{ overflowX: 'auto' }}>
            <table className="tbl lwa-cal">
              <thead><tr><th>Day</th>{SLOTS.map(s => <th key={s}>{s}</th>)}</tr></thead>
              <tbody>{dates.map(d => (
                <tr key={d} className={d === today ? 'is-today' : undefined}>
                  <th className="nowrap">{day(d)}</th>
                  {SLOTS.map(s => {
                    const list = at(d, s)
                    return <td key={s}>{list.length ? list.map(b => (
                      <div key={b.id} className={`lwa-slot ${b.meta.offer === 'ringan' ? 'is-ringan' : ''} ${b.status !== 'paid' ? 'is-unpaid' : ''}`} title={`${OFFER_LABEL[b.meta.offer]} · ${BOOK_LABEL[b.status]}`}>
                        {b.title}<small>{b.meta.offer === 'ringan' ? 'Ringan' : 'Gerak'}{b.status !== 'paid' ? ' · unpaid' : ''}</small>
                      </div>)) : <span className="muted small">—</span>}</td>
                  })}
                </tr>))}
              </tbody>
            </table>
          </div>
          <h2 className="os-h">All bookings</h2>
          {bookings.length ? (
            <div style={{ overflowX: 'auto' }}>
              <table className="tbl">
                <thead><tr><th>Booked</th><th>Customer</th><th>What</th><th>When</th><th>Price</th><th>Status</th><th /></tr></thead>
                <tbody>{bookings.filter(b => b.status !== 'pending' || Date.parse(b.created) > Date.now() - 86_400_000).map(b => (
                  <tr key={b.id}>
                    <td className="nowrap">{when(b.created)}</td>
                    <td>{b.title}<br /><span className="muted small">{b.meta.phone}{b.meta.email ? <><br />{b.meta.email}</> : null}</span>{b.notes && <div className="small muted">“{b.notes}”</div>}</td>
                    <td>{OFFER_LABEL[b.meta.offer] || b.meta.offer}{b.meta.visits ? <div className="muted small">{b.meta.visits} visits · {b.meta.valid_days} days</div> : b.meta.valid_days ? <div className="muted small">{b.meta.valid_days} days</div> : null}</td>
                    <td className="nowrap">{b.meta.date ? `${day(b.meta.date)} · ${b.meta.slot}` : '—'}</td>
                    <td className="nowrap">{fmtIDR(b.amount)}</td>
                    <td><span className={`pill ${pillFor(b.status)}`}>{BOOK_LABEL[b.status] || b.status}</span>{b.meta.attendance && <div className="small muted">{b.meta.attendance === 'attended' ? '✓ came' : '✗ didn’t come'}</div>}</td>
                    <td><LwBookingActions id={b.id} status={b.status} attendance={b.meta.attendance} canEdit={canEdit} /></td>
                  </tr>))}
                </tbody>
              </table>
            </div>
          ) : <p className="empty">No bookings yet.</p>}
          <p className="muted small">Prices: {OFFERS.map(o => `${OFFER_LABEL[o.key]} ${fmtIDR(o.idr)}`).join(' · ')}</p>
        </>
      })()}

      {view === 'visitors' && (() => {
        const total = visits.reduce((a, v) => a + (Number(v.meta.visitors) || 0), 0)
        const joined = (f: string) => waitlist.filter(w => w.meta.from === f).length
        const rows = FROM.map(f => ({ f, seen: visits.reduce((a, v) => a + (Number(v.meta.from?.[f]) || 0), 0), joined: joined(f) })).filter(r => r.seen || r.joined).sort((a, b) => b.seen - a.seen)
        return visits.length || rows.length ? <>
          <div className="lwa-filter lwa-sum"><span>{total} visits in the last {visits.length} days with visitors</span></div>
          <div style={{ overflowX: 'auto' }}>
            <table className="tbl">
              <thead><tr><th>Came from</th><th>Visits</th><th>Share</th><th>Joined the waitlist (all time)</th></tr></thead>
              <tbody>{rows.map(r => <tr key={r.f}><td>{FROM_LABEL[r.f]}</td><td>{r.seen}</td><td>{total ? Math.round(r.seen / total * 100) : 0}%</td><td>{r.joined}</td></tr>)}</tbody>
            </table>
          </div>
          <div style={{ overflowX: 'auto', marginTop: 18 }}>
            <table className="tbl">
              <thead><tr><th>Day</th><th>Visits</th><th>Came from</th></tr></thead>
              <tbody>{visits.map(v => <tr key={v.id}><td className="nowrap">{v.due ? day(v.due) : ''}</td><td>{Number(v.meta.visitors) || 0}</td><td className="small">{FROM.filter(f => v.meta.from?.[f]).map(f => `${FROM_LABEL[f]} ${v.meta.from[f]}`).join(' · ')}</td></tr>)}</tbody>
            </table>
          </div>
          <div style={{ overflowX: 'auto', marginTop: 18 }}>
            <table className="tbl">
              <thead><tr><th>When you share on</th><th>Use this link</th></tr></thead>
              <tbody>{(['whatsapp', 'tiktok', 'facebook', 'email'] as const).map(f => <tr key={f}><td>{FROM_LABEL[f]}</td><td style={{ userSelect: 'all' }}>https://www.legerewear.com/?utm_source={f}</td></tr>)}</tbody>
            </table>
          </div>
          <p className="muted small">One visit per browser per day, including your own. Instagram adds its own label, so its bio link needs no change. The other apps can hide themselves and show as Direct, so use the links above.</p>
        </> : <p className="empty">No visits counted yet. They show here from the day the counter goes live.</p>
      })()}

      {view === 'waitlist' && (() => {
        const wanted = new Map<string, number>()
        for (const w of waitlist) for (const i of (w.meta.interests || []) as string[]) { const k = i.split(' · ')[0]; wanted.set(k, (wanted.get(k) || 0) + 1) }
        const emails = waitlist.filter(w => w.meta.marketing_ok && w.meta.email).map(w => String(w.meta.email))
        const byCountry = (c: string) => waitlist.filter(w => w.meta.country === c).length
        return <>
          <div className="lwa-filter lwa-sum">
            {COUNTRY_LIST.filter(c => c !== 'INTL').map(c => <span key={c}>{FLAG[c]} {byCountry(c)}</span>)}<span>🌍 Other {byCountry('INTL') + byCountry('OTHER')}</span>
            {canEdit && emails.length > 0 && <CopyEmails emails={emails} />}
            {canEdit && <LwLaunchEmails open={!PRE_LAUNCH} waiting={waitlist.filter(w => w.meta.email && !w.meta.code_sent && w.meta.marketing_ok !== false).length} />}
          </div>
          {wanted.size > 0 && <p className="small">Most wanted: {[...wanted].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} (${n})`).join(' · ')}</p>}
          {waitlist.length ? (
            <div style={{ overflowX: 'auto' }}>
              <table className="tbl">
                <thead><tr><th>Joined</th><th>Name</th><th>Email</th><th>Country</th><th>Came from</th><th>Wants</th><th>15% code</th><th>Status</th></tr></thead>
                <tbody>{waitlist.map(w => (
                  <tr key={w.id}>
                    <td className="nowrap">{when(w.created)}</td>
                    <td>{w.name}</td>
                    <td className="small">{w.meta.email}</td>
                    <td>{FLAG[w.meta.country as Country] || w.meta.country || ''}</td>
                    <td className="small nowrap">{FROM_LABEL[asFrom(w.meta.from)!] || '—'}</td>
                    <td className="small">{((w.meta.interests || []) as string[]).join('; ') || '—'}</td>
                    <td className="small nowrap">{w.meta.code || '—'}{w.meta.code_used ? ' · used' : w.meta.code_sent ? ' · emailed' : ''}</td>
                    <td><span className={`pill ${w.status === 'won' ? 'paid' : 'new'}`}>{w.status === 'won' ? 'Bought' : 'Waiting'}</span></td>
                  </tr>))}
                </tbody>
              </table>
            </div>
          ) : <p className="empty">Nobody on the waitlist yet.</p>}
          <p className="muted small">Everyone here also appears in CRM → Pipeline (business: Store). Each person has their own 15% code (one use, only with their email). It is emailed to them with the launch email.</p>
        </>
      })()}

      {view === 'reviews' && (
        reviews.length ? (
          <div className="lwa-reviews">
            {reviews.map(r => {
              const p = products.find(x => x.id === r.productId)
              return (
                <div key={r.id} className={`lwa-review ${r.status}`}>
                  <div className="lwa-review-h">
                    <span className="lwa-stars">{'★'.repeat(r.stars)}<span>{'★'.repeat(5 - r.stars)}</span></span>
                    <b>{p?.name.en || `Product #${r.productId}`}</b>
                    <span className={`pill ${r.status === 'approved' ? 'paid' : r.status === 'pending' ? 'pending' : 'draft'}`}>{r.status === 'approved' ? 'Showing' : r.status === 'pending' ? 'Waiting for you' : 'Hidden'}</span>
                  </div>
                  <p>{r.text || <i className="muted">(no words, stars only)</i>}</p>
                  {r.photos.length > 0 && <div className="lwa-review-ph">{r.photos.map(u => <a key={u} href={u} target="_blank" rel="noreferrer">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={u} alt="" /></a>)}</div>}
                  <p className="small muted">{r.name} · {FLAG[r.country as Country] || r.country}{r.size ? ` · size ${r.size}` : ''} · order {r.ref} · {when(r.created)}</p>
                  <LwReviewActions id={r.id} status={r.status} canEdit={canEdit} />
                </div>
              )
            })}
          </div>
        ) : <p className="empty">No reviews yet. Buyers get a review email when you mark their order Delivered.</p>
      )}
    </>
  )
}
