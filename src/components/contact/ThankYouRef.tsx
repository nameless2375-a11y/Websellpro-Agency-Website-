'use client'

import { useEffect, useState } from 'react'

/** Shows the reference id of the enquiry just sent, if this browser holds one. */
export default function ThankYouRef() {
  const [ref, setRef] = useState<string | null>(null)

  useEffect(() => {
    try {
      const id = sessionStorage.getItem('wsp-last-ref')
      if (id && /^WSP-[A-Z0-9]{12}$/.test(id)) setRef(id)
    } catch {
      /* no storage: the confirmation still stands without the reference */
    }
  }, [])

  if (!ref) return null
  return (
    <p className="mt-6 text-small text-ink-muted">
      Your reference: <span className="font-medium text-ink">{ref}</span>. Quote it if you write to
      us about this message.
    </p>
  )
}
