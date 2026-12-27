import { legereCtx } from '../ctx'
import { pageMeta } from '../meta'
import { BookingForm, WaitlistForm } from '../LegereClient'
import { takenPlaces } from '@/lib/legere-db'
import { xenditReady } from '@/lib/xendit'
import { OFFERS, PRE_LAUNCH, SLOTS, bookableDates, fmtIDR, slotPassed, wibToday } from '@/lib/legere'

export const dynamic = 'force-dynamic'
export const generateMetadata = () => pageMeta(t => ({ title: t.studio_t, description: t.studio_d }))

export default async function LegereStudio() {
  const { lang, t } = await legereCtx()
  const dates = bookableDates()
  const taken = await takenPlaces(wibToday())
  const passed = dates.flatMap(d => SLOTS.filter(s => slotPassed(d, s)).map(s => `${d}|${s}`))
  return (
    <section className="lw-page">
      <div className="lw-wrap">
        <div className="lw-center">
          <div className="lw-kicker">{t.studio_k}</div>
          <h1 className="lw-h2">{t.studio_t}</h1>
          <p className="lw-city">📍 {t.studio_city}</p>
          <p className="lw-lead">{t.studio_d}</p>
        </div>
        <div className="lw-studio">
          <div>
            <div className="lw-offer-list">
              {OFFERS.map(o => (
                <div key={o.key} className={`lw-offer-row ${o.key === 'ringan' ? 'is-ringan' : ''}`}>
                  <div>
                    <div className="lw-offer-n">{t.offers[o.key].t}</div>
                    <p>{t.offers[o.key].d}</p>
                  </div>
                  {!PRE_LAUNCH && <div className="lw-offer-p">{fmtIDR(o.idr)}</div>}
                </div>
              ))}
            </div>
            <div className="lw-hours">
              <div className="lw-opt-l">{t.hours_t}</div>
              <p>{t.hours_d}</p>
              <p className="lw-small lw-muted">{t.studio_note}</p>
            </div>
          </div>
          <div className="lw-card" id="book">
            {PRE_LAUNCH ? <WaitlistForm lang={lang} /> : <>
              <p className="lw-offer">{t.book_t}</p>
              <BookingForm lang={lang} dates={dates} taken={taken} passed={passed} payOnline={xenditReady('id')} />
            </>}
          </div>
        </div>
      </div>
    </section>
  )
}
