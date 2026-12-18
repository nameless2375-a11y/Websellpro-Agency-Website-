/**
 * One place that talks to gtag. `window.gtag` exists only after the visitor accepts the
 * analytics banner and GA4 has been configured, so every call here is a silent no-op
 * otherwise: tracking can never break a page or run without consent.
 *
 * Event vocabulary (GA4 custom events, snake_case):
 *   contact_form_start      first interaction with the form (once per page load)
 *   generate_lead           enquiry stored after a confirmed successful submission
 *   contact_form_fail       delivery failed; params: reason
 *   whatsapp_click | email_click | phone_click
 *   cta_click               params: cta (label)
 *   portfolio_open          params: site (slug)
 *   service_page_view       params: page_path
 *
 * Params carry labels and slugs only. Never a name, email, phone, message or any form value.
 */

type Params = Record<string, string | number | boolean>

export const CTA_IDS = [
  'hero_primary',
  'hero_secondary',
  'nav_cta',
  'services_cta',
  'work_cta',
] as const

export type CtaId = (typeof CTA_IDS)[number]

export function isCtaId(value: string | undefined): value is CtaId {
  return value !== undefined && CTA_IDS.some((id) => id === value)
}

declare global {
  interface Window {
    dataLayer?: unknown[]
    gtag?: (...args: unknown[]) => void
  }
}

const once = new Set<string>()

export function track(name: string, params: Params = {}) {
  if (typeof window === 'undefined' || typeof window.gtag !== 'function') return
  window.gtag('event', name, params)
}

/** Fires at most once per page load per key; for events like "form started". */
export function trackOnce(key: string, name: string, params: Params = {}) {
  if (once.has(key)) return
  once.add(key)
  track(name, params)
}
