'use client'

import Link from 'next/link'
import Script from 'next/script'
import { useEffect, useState } from 'react'

const GA_ID = process.env.NEXT_PUBLIC_GA_ID
const KEY = 'wsp-analytics-consent'

/**
 * Google Analytics 4, loaded only after the visitor accepts. Renders nothing at all
 * while NEXT_PUBLIC_GA_ID is unset. The banner is shown to every visitor rather than
 * only EU/UK/Swiss ones: one rule, and stricter than required.
 */
export default function Analytics() {
  const [consent, setConsent] = useState<'granted' | 'denied' | null | undefined>(undefined)

  useEffect(() => {
    if (!GA_ID) return
    const saved = localStorage.getItem(KEY)
    setConsent(saved === 'granted' || saved === 'denied' ? saved : null)
  }, [])

  if (!GA_ID || consent === undefined) return null

  const choose = (v: 'granted' | 'denied') => {
    localStorage.setItem(KEY, v)
    setConsent(v)
  }

  return (
    <>
      {consent === 'granted' && (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="afterInteractive" />
          <Script id="ga4" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${GA_ID}',{anonymize_ip:true});`}
          </Script>
        </>
      )}
      {consent === null && (
        <div role="region" aria-label="Analytics consent" className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-xl rounded-md border border-rule bg-paper-raised p-5 shadow-sm sm:inset-x-auto sm:right-5 sm:bottom-5">
          <p className="text-small text-ink-body">
            May we count your visit with Google Analytics? It helps us see which pages are useful.
            No ads, and nothing is sold. <Link href="/privacy" className="text-accent underline underline-offset-4">Privacy</Link>
          </p>
          <div className="mt-4 flex gap-3">
            <button type="button" onClick={() => choose('granted')} className="inline-flex min-h-10 items-center rounded-md bg-accent px-4 text-small font-medium text-paper hover:bg-accent-hover">
              Accept
            </button>
            <button type="button" onClick={() => choose('denied')} className="inline-flex min-h-10 items-center rounded-md border border-rule px-4 text-small font-medium text-ink hover:border-ink">
              Decline
            </button>
          </div>
        </div>
      )}
    </>
  )
}
