import Link from 'next/link'
import { legereCtx } from '../ctx'
import { DetailsForm, LoginForm, LogoutButton, WishCount } from '../LegereAccount'
import { Stars } from '../LegerePlus'
import { accountData, accountEmail, getAccount } from '@/lib/legere-account'
import { lwProducts } from '@/lib/legere-db'
import { MY_STATES } from '@/lib/legere'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Account', robots: { index: false } }

export default async function LegereAccountPage({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  const { lang, t, pre, country } = await legereCtx()
  const email = await accountEmail()
  const acct = email ? await getAccount(email) : null

  if (!acct) {
    const sp = await searchParams
    return (
      <section className="lw-page">
        <div className="lw-wrap lw-ac-narrow">
          <div className="lw-center">
            <h1 className="lw-h2">{t.ac_t}</h1>
            <p className="lw-lead">{t.ac_d}</p>
          </div>
          <LoginForm lang={lang} expired={sp.expired === '1'} />
        </div>
      </section>
    )
  }

  const [{ orders, reviews, code, waitlist }, products] = await Promise.all([accountData(acct.email, lang), lwProducts()])
  const pName = (id: number) => products.find(p => p.id === id)?.name[lang] || ''
  const money = (n: number, cur: string) => (cur === 'IDR' ? 'Rp ' + Math.round(n).toLocaleString('id-ID') : 'RM ' + (Number.isInteger(n) ? n : n.toFixed(2)))
  const day = (s: string) => new Date(s).toLocaleDateString(lang === 'en' ? 'en-GB' : lang === 'ms' ? 'ms-MY' : 'id-ID', { day: 'numeric', month: 'short', year: 'numeric' })

  return (
    <section className="lw-page">
      <div className="lw-wrap lw-ac">
        <div className="lw-ac-head">
          <div>
            <h1 className="lw-h2">{t.ac_hi}{acct.name ? `, ${acct.name.split(' ')[0]}` : ''}</h1>
            <p className="lw-muted lw-small">{acct.email} · <LogoutButton lang={lang} /></p>
          </div>
        </div>

        <div className="lw-ac-grid">
          <div className="lw-ac-main">
            <h2 className="lw-h3">{t.ac_orders}</h2>
            {orders.length === 0 ? <p className="lw-muted">{t.ac_no_orders}</p> : orders.map(o => (
              <article key={o.ref} className="lw-card lw-ac-order">
                <div className="lw-ac-order-h">
                  <span><b>{t.ac_order} {o.ref}</b> · <span className="lw-muted">{day(o.created)}</span></span>
                  <span className={`lw-ac-st is-${o.status}`}>{t.ac_st[o.status] || o.status}</span>
                </div>
                <ul className="lw-ac-lines">
                  {o.lines.map((l, i) => <li key={i}>{l.qty} × {l.name}{l.opt && <span className="lw-muted"> · {l.opt}</span>}</li>)}
                </ul>
                <div className="lw-ac-order-f">
                  <b>{money(o.total, o.currency)}</b>
                  {o.tracking && <span className="lw-small">{t.ac_track}: <b>{o.tracking}</b>{o.courier && ` (${o.courier})`}</span>}
                  {o.trackUrl && <a className="lw-link" href={o.trackUrl} target="_blank" rel="noopener noreferrer">{t.ac_track_btn} →</a>}
                  {o.status === 'delivered' && o.reviewHref && <Link className="lw-link" href={`${pre}${o.reviewHref}`}>{t.ac_review_btn} →</Link>}
                </div>
              </article>
            ))}

            <h2 className="lw-h3">{t.ac_reviews}</h2>
            {reviews.length === 0 ? <p className="lw-muted">{t.ac_no_reviews}</p> : reviews.map((r, i) => (
              <div key={i} className="lw-ac-rv">
                <div><Stars n={r.stars} /> <b>{pName(r.productId)}</b> <span className={`lw-ac-st is-${r.status}`}>{t.ac_rv[r.status] || r.status}</span></div>
                {r.text && <p>{r.text}</p>}
              </div>
            ))}
          </div>

          <aside className="lw-ac-side">
            {(code || waitlist) && (
              <div className="lw-card lw-ac-box">
                <h2 className="lw-h3">{t.ac_code}</h2>
                {code ? <>
                  <p className={`lw-ac-code ${code.used ? 'is-used' : ''}`}>{code.code}</p>
                  <p className="lw-small lw-muted">{code.used ? t.ac_code_used : t.ac_code_d}</p>
                </> : <p className="lw-small lw-muted">{t.ac_code_soon}</p>}
              </div>
            )}
            <div className="lw-card lw-ac-box">
              <h2 className="lw-h3">{t.ac_wish}</h2>
              <p className="lw-small lw-muted">{t.ac_wish_d}</p>
              <WishCount lang={lang} href={`${pre}/wishlist`} />
            </div>
            <div className="lw-card lw-ac-box">
              <h2 className="lw-h3">{t.ac_addr}</h2>
              <p className="lw-small lw-muted">{t.ac_addr_d}</p>
              <DetailsForm lang={lang} country={country} myStates={MY_STATES} init={{ name: acct.name, phone: acct.phone, address: acct.address }} />
            </div>
          </aside>
        </div>
      </div>
    </section>
  )
}
