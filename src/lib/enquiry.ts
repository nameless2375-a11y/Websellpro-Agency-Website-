/**
 * The enquiry contract, shared by the form (browser) and /api/contact (server).
 * Payload keys also match docs/reference/contact-intake.gs — change all three together.
 */

export const BUSINESS_CATEGORIES = [
  'Cafe or restaurant',
  'Dental practice or clinic',
  'Gym or fitness',
  'Salon or spa',
  'Real estate or interiors',
  'Other',
] as const

export const SERVICES_REQUIRED = [
  'New website',
  'Rebuild or rescue an existing site',
  'Fixed-price local business site',
  'Not sure yet',
] as const

/** Client-only budget guidance. It is included in the message, never a new payload key. */
export const BUDGET_OPTIONS = [
  'Under ₹10,000',
  '₹10,000–₹20,000',
  '₹20,000–₹35,000',
  '₹35,000+',
  'Not sure yet',
] as const

export const LIMITS = {
  name: 120,
  email: 200,
  phone: 30,
  businessName: 160,
  message: 5000,
  path: 200,
  utm: 100,
  referrer: 100,
} as const

/**
 * Version of the privacy notice the visitor agreed to; stored beside the consent.
 *
 * Must equal the version stamped on /privacy-policy AND the CONSENT_VERSION in
 * docs/reference/contact-intake.gs — the route, the policy page and the Apps Script
 * are one contract. Bumped 2026-12-21 from privacy-2026-10-31 to match the
 * 2026-12-20 policy revision (WhatsApp coverage, Google processor disclosure,
 * security practices, deletion details). The deployed Apps Script must be redeployed
 * with the same version before this is promoted; it accepts the previous version
 * only during the transition window (see contact-intake.gs).
 */
export const CONSENT_VERSION = 'privacy-2026-12-20'

export const SUBMISSION_ID = /^WSP-[A-Z0-9]{12}$/
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** Returns the digits-and-plus form, or null when it is not a plausible phone number. */
export function normalisePhone(raw: string): string | null {
  const cleaned = raw.replace(/[^\d+]/g, '')
  const digits = cleaned.replace(/\D/g, '')
  if (digits.length < 7 || digits.length > 15) return null
  return cleaned.startsWith('+') ? `+${digits}` : digits
}

/** WSP-XXXXXXXXXXXX. Crypto-random, no ambiguous characters needed: it is only an id. */
export function newSubmissionId(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const bytes = new Uint8Array(12)
  crypto.getRandomValues(bytes)
  return `WSP-${Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('')}`
}

export type Attribution = {
  landingPage: string
  referrer: string
  utmSource: string
  utmMedium: string
  utmCampaign: string
}
