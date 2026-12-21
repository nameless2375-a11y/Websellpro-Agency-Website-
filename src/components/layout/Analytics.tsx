'use client'

import Link from 'next/link'
import Script from 'next/script'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { captureAttribution, utmQuery } from '@/lib/attribution'
import { isCtaId, track } from '@/lib/analytics'

const KEY = 'wsp-analytics-consent'

function getGAId(): string | undefined {
  return process.env.NEXT_PUBLIC_GA_ID
}

/**
 * Google Analytics 4, loaded only after the visitor accepts. Renders no banner and loads
 * nothing while NEXT_PUBLIC_GA_ID is unset. The banner is shown to every visitor rather
 * than only EU/UK/Swiss ones: one rule, and stricter than required.
 *
 * Also records first-touch attribution for the enquiry form. That is first-party, stays in
 * sessionStorage, and does not depend on analytics consent (see lib/attribution.ts).
 *
 * Page views are sent by hand: the App Router changes pages without a reload, which GA's
 * automatic page_view would miss. page_location carries only utm_* tags, never other
 * query parameters, so campaign attribution survives and nothing personal can leak.
 */
export default function Analytics() {
  const GA_ID = getGAId()
  const [consent, setConsent] = useState<'granted' | 'denied' | null | undefined>(undefined)
  const pathname = usePathname()
  const lastPageView = useRef<string | null>(null)
  const configured = useRef(false)

  useEffect(() => {
    captureAttribution()
  }, [])

  useEffect(() => {
    if (!GA_ID) return
    try {
      const saved = localStorage.getItem(KEY)
      setConsent(saved === 'granted' || saved === 'denied' ? saved : null)
    } catch {
      setConsent(null)
    }
  }, [GA_ID])

  // Define gtag ourselves, before the library arrives: calls queue on dataLayer and are
  // replayed when gtag.js loads, so an early page_view is not lost to a script race.
  useEffect(() => {
    if (!GA_ID || consent !== 'granted' || configured.current) return
    configured.current = true
    window.dataLayer = window.dataLayer || []
    window.gtag = function gtag() {
      // gtag.js only understands the Arguments object, not an array.
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer!.push(arguments)
    }
    window.gtag('js', new Date())
    window.gtag('config', GA_ID, { anonymize_ip: true, send_page_view: false })
  }, [consent, GA_ID])

  // One page_view per path, however many times React re-runs this effect.
  useEffect(() => {
    if (consent !== 'granted' || typeof window.gtag !== 'function') return
    if (lastPageView.current === pathname) return
    lastPageView.current = pathname
    track('page_view', {
      page_title: document.title,
      page_location: `${window.location.origin}${pathname}${utmQuery()}`,
      page_path: pathname,
    })
    if (pathname === '/services') track('service_page_view', { page_path: pathname })
  }, [consent, pathname, GA_ID])

  // Delegated click tracking: any link, anywhere, without wiring each component.
  useEffect(() => {
    if (consent !== 'granted') return
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!a) return
      const href = a.getAttribute('href') ?? ''
      const page = window.location.pathname
      if (/^https?:\/\/(wa\.me|api\.whatsapp\.com)\//.test(href)) track('whatsapp_click', { page })
      else if (href.startsWith('mailto:')) track('email_click', { page })
      else if (href.startsWith('tel:')) track('phone_click', { page })
      else if (a.dataset.site) track('portfolio_open', { site: a.dataset.site, page })
      else if (isCtaId(a.dataset.cta)) track('cta_click', { cta: a.dataset.cta, page })
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [consent])

  if (!GA_ID || consent === undefined) return null

  const choose = (v: 'granted' | 'denied') => {
    try {
      localStorage.setItem(KEY, v)
    } catch {
      /* the choice still applies for this visit */
    }
    setConsent(v)
  }

  return (
    <>
      {consent === 'granted' && (
        <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="afterInteractive" />
      )}
      {consent === null && (
        // Compact on phones (about 15 percent of a 390x844 screen, was 20): tighter padding, the one explanatory
        // sentence drops below `sm` (what is counted, by whom, and the privacy link all stay), and the two buttons
        // share the row at equal size. The bottom offset respects the iPhone home-indicator inset.
        <div role="region" aria-label="Analytics consent" className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 mx-auto max-w-xl rounded-md border border-rule bg-paper-raised p-3.5 shadow-sm sm:inset-x-auto sm:right-5 sm:bottom-5 sm:p-5">
          <p className="text-[0.875rem] leading-snug text-ink-body sm:text-small sm:leading-normal">
            May we count your visit with Google Analytics?<span className="hidden sm:inline"> It helps us see which pages are useful.</span>{' '}
            No ads, and nothing is sold. <Link href="/privacy-policy" className="-my-3.5 inline-block py-3.5 text-accent underline underline-offset-4">Privacy Policy</Link>
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:mt-4 sm:flex sm:gap-3">
            <button type="button" onClick={() => choose('granted')} className="inline-flex min-h-11 items-center justify-center rounded-md bg-accent px-4 text-small font-medium text-paper hover:bg-accent-hover">
              Accept
            </button>
            <button type="button" onClick={() => choose('denied')} className="inline-flex min-h-11 items-center justify-center rounded-md border border-rule-strong px-4 text-small font-medium text-ink hover:border-ink">
              Decline
            </button>
          </div>
        </div>
      )}
    </>
  )
}
