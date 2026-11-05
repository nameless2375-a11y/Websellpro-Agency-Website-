/**
 * WhatsApp-first project enquiry: the options, the validation and the message builder.
 *
 * Pure functions only (no DOM, no site config import) so `.validation/redesign/enquiry-test.mjs`
 * can run them under plain Node. Nothing here sends anything: the output is a wa.me click-to-chat
 * URL, a mailto URL and the message text. The visitor presses Send inside WhatsApp themselves.
 *
 * What this is NOT: a lead integration. A conversation that starts in WhatsApp never reaches the
 * Google Sheet behind /api/contact. That trade-off is recorded in docs/WHATSAPP-ENQUIRY-FLOW.md.
 */

export const SERVICE_OPTIONS = [
  { id: 'business', label: 'Business website', hint: 'Services, credibility, enquiries' },
  { id: 'restaurant', label: 'Restaurant or café website', hint: 'Menu, gallery, find us' },
  { id: 'ecommerce', label: 'E-commerce', hint: 'Sell products online' },
  { id: 'redesign', label: 'Website redesign', hint: 'Rebuild an existing site' },
  { id: 'other', label: 'Something else', hint: 'Tell us in your own words' },
] as const

export const CATEGORY_OPTIONS = [
  'Cafe or restaurant',
  'Dental practice or clinic',
  'Gym or fitness',
  'Salon or spa',
  'Real estate or interiors',
  'Shop or retail',
  'Professional services',
  'Other',
] as const

export const OBJECTIVE_OPTIONS = [
  'Get more enquiries or bookings',
  'Look credible online',
  'Sell products online',
  'Replace an outdated site',
  'Not sure yet',
] as const

export type ServiceId = (typeof SERVICE_OPTIONS)[number]['id']

export type EnquiryDraft = {
  service: ServiceId | ''
  businessName: string
  category: string
  website: string
  need: string
  objective: string
  extra: string
  yourName: string
}

export const EMPTY_DRAFT: EnquiryDraft = {
  service: '',
  businessName: '',
  category: '',
  website: '',
  need: '',
  objective: '',
  extra: '',
  yourName: '',
}

/** Field caps keep the wa.me URL well under the length browsers and WhatsApp accept. */
export const CAPS = {
  businessName: 120,
  category: 60,
  website: 200,
  need: 700,
  objective: 80,
  extra: 500,
  yourName: 80,
} as const

export const STEP_LABELS = ['Service', 'Business', 'Project', 'Send'] as const

const clean = (value: string, max: number) => value.replace(/\s+/g, ' ').trim().slice(0, max)
/** Keeps line breaks the visitor typed, collapses everything else. */
const cleanMultiline = (value: string, max: number) =>
  value
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
    .slice(0, max)

/** Accepts "example.com" or a full URL; returns a display string or '' when it is not a plausible site. */
export function normaliseWebsite(raw: string): string {
  const value = clean(raw, CAPS.website)
  if (!value) return ''
  const candidate = /^https?:\/\//i.test(value) ? value : `https://${value}`
  try {
    const url = new URL(candidate)
    if (!/^https?:$/.test(url.protocol) || !url.hostname.includes('.')) return ''
    return url.hostname + (url.pathname !== '/' ? url.pathname : '')
  } catch {
    return ''
  }
}

export type StepErrors = Partial<Record<keyof EnquiryDraft, string>>

/** Step index is 0-based: 0 service, 1 business, 2 project, 3 send (nothing to validate). */
export function validateStep(step: number, draft: EnquiryDraft): StepErrors {
  const errors: StepErrors = {}
  if (step === 0 && !draft.service) errors.service = 'Choose the closest match.'
  if (step === 1) {
    if (clean(draft.businessName, CAPS.businessName).length < 2) errors.businessName = 'Tell us the business name.'
    if (!draft.category) errors.category = 'Pick a category.'
    if (draft.website.trim() && !normaliseWebsite(draft.website)) {
      errors.website = 'That does not look like a web address. Leave it blank if there is no site yet.'
    }
  }
  if (step === 2) {
    if (cleanMultiline(draft.need, CAPS.need).length < 10) errors.need = 'Please write a little more: at least 10 characters, in your own words. For example: "A website for my cafe with the menu and a table-booking button."'
    if (!draft.objective) errors.objective = 'Choose the main objective.'
  }
  return errors
}

export function validateAll(draft: EnquiryDraft): { step: number; errors: StepErrors } | null {
  for (let step = 0; step < 3; step += 1) {
    const errors = validateStep(step, draft)
    if (Object.keys(errors).length) return { step, errors }
  }
  return null
}

/** The structured message the visitor sees, can edit in WhatsApp, and must send themselves. */
export function buildMessage(draft: EnquiryDraft): string {
  const service = SERVICE_OPTIONS.find((option) => option.id === draft.service)?.label ?? 'Website project'
  const business = clean(draft.businessName, CAPS.businessName)
  const category = clean(draft.category, CAPS.category)
  const website = normaliseWebsite(draft.website)
  const need = cleanMultiline(draft.need, CAPS.need)
  const objective = clean(draft.objective, CAPS.objective)
  const extra = cleanMultiline(draft.extra, CAPS.extra)
  const name = clean(draft.yourName, CAPS.yourName)

  const lines = [
    name ? `Hi WebSellPro, this is ${name}. I would like to start a website project.` : 'Hi WebSellPro, I would like to start a website project.',
    '',
    `Service: ${service}`,
    `Business: ${business}${category ? ` (${category})` : ''}`,
  ]
  if (website) lines.push(`Existing website: ${website}`)
  lines.push('', `What we need: ${need}`)
  if (objective) lines.push(`Main objective: ${objective}`)
  if (extra) lines.push(`Also: ${extra}`)
  lines.push('', 'Sent from websellpro.si')
  return lines.join('\n')
}

/** Official click-to-chat URL. Returns null when no number is configured, so the UI can say so. */
export function buildWhatsAppUrl(number: string, message: string): string | null {
  const digits = number.replace(/\D/g, '')
  if (digits.length < 8 || digits.length > 15) return null
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`
}

export function buildMailto(email: string, message: string, business: string): string {
  const subject = `Website project enquiry${business ? `: ${clean(business, 60)}` : ''}`
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`
}
