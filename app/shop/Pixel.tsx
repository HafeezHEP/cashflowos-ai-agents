'use client'

import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'
import Script from 'next/script'

/** Meta (Facebook) Pixel "HEP Shop". Basic mode: page views, product views, checkouts and
 *  purchases with the RM amount. No name, email or phone is ever sent to Meta. */
export const PIXEL_ID = '2116087909090218'

type Fbq = (...args: unknown[]) => void
const fbq: Fbq = (...args) => { try { (window as unknown as { fbq?: Fbq }).fbq?.(...args) } catch { /* blocked */ } }

export function fbqTrack(event: string, data?: Record<string, unknown>, eventID?: string) {
  fbq('track', event, data ?? {}, eventID ? { eventID } : undefined)
}

/** Loads the Pixel once and records a PageView on every page change. */
export function MetaPixel() {
  const path = usePathname()
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return } // the loader sends the first PageView
    fbq('track', 'PageView')
  }, [path])
  return (
    <>
      <Script id="meta-pixel" strategy="afterInteractive">{`
!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};
if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;
s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
fbq('set','autoConfig',false,'${PIXEL_ID}');
fbq('init','${PIXEL_ID}');fbq('track','PageView');`}</Script>
      <noscript>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img height="1" width="1" style={{ display: 'none' }} alt="" src={`https://www.facebook.com/tr?id=${PIXEL_ID}&ev=PageView&noscript=1`} />
      </noscript>
    </>
  )
}

/** Sends one Pixel event when the page opens. With onceKey it is sent only once per browser (for Purchase). */
export function PixelEvent({ event, data, eventID, onceKey }: { event: string; data?: Record<string, unknown>; eventID?: string; onceKey?: string }) {
  useEffect(() => {
    if (onceKey) {
      try { if (localStorage.getItem(onceKey)) return; localStorage.setItem(onceKey, '1') } catch { /* private mode */ }
    }
    // the Pixel script may still be loading; fbq queues calls once the stub exists, so wait for it briefly
    let tries = 0
    const go = () => {
      if ((window as unknown as { fbq?: Fbq }).fbq) fbqTrack(event, data, eventID)
      else if (tries++ < 20) setTimeout(go, 250)
    }
    go()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return null
}
