'use client'

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import {
  CAPS,
  CATEGORY_OPTIONS,
  EMPTY_DRAFT,
  OBJECTIVE_OPTIONS,
  SERVICE_OPTIONS,
  STEP_LABELS,
  buildMailto,
  buildMessage,
  buildWhatsAppUrl,
  validateAll,
  validateStep,
  type EnquiryDraft,
  type StepErrors,
} from '@/lib/whatsapp'

export type Contact = { whatsappNumber: string; email: string; phone: string; phoneHref: string }

/** Map URL category param to CATEGORY_OPTIONS value. */
function mapCategoryParam(param: string): string | undefined {
  const lower = param.toLowerCase()
  const mapping: Record<string, string> = {
    cafe: 'Cafe or restaurant',
    café: 'Cafe or restaurant',
    restaurant: 'Cafe or restaurant',
    gym: 'Gym or fitness',
    clinic: 'Dental practice or clinic',
    dentist: 'Dental practice or clinic',
    salon: 'Salon or spa',
    bakery: 'Shop or retail',
    'real estate': 'Real estate or interiors',
    'interior design': 'Real estate or interiors',
    'yoga studio': 'Professional services',
  }
  return mapping[lower]
}

/**
 * The guided project enquiry. Four steps, then a prepared WhatsApp message.
 *
 * Nothing here sends anything or stores anything: the answers stay in this component's state, the
 * "Open WhatsApp" button is a plain wa.me link the visitor taps, and they press Send inside
 * WhatsApp. No answer is passed to analytics (the site's analytics hook only sees that a WhatsApp
 * link was clicked, with the page path). It is not a lead integration: a chat started this way
 * does not reach the Google Sheet behind /api/contact.
 */
export default function EnquiryJourney({ contact, headingLevel = 3 }: { contact: Contact; /** Level of the step titles: 3 under a section h2 (home), 2 directly under a page h1 (/contact). */ headingLevel?: 2 | 3 }) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3'
  const uid = useId()
  const searchParams = useSearchParams()
  const urlCategory = searchParams.get('category')
  const initialCategory = useMemo(() => (urlCategory ? mapCategoryParam(urlCategory) : undefined), [urlCategory])

  const [step, setStep] = useState(0)
  const [draft, setDraft] = useState<EnquiryDraft>(initialCategory ? { ...EMPTY_DRAFT, category: initialCategory } : EMPTY_DRAFT)
  const [errors, setErrors] = useState<StepErrors>({})
  const [copied, setCopied] = useState<'idle' | 'done' | 'failed'>('idle')
  const heading = useRef<HTMLHeadingElement>(null)
  const first = useRef(true)

  // Move focus to the new step's heading so keyboard and screen-reader users follow the journey.
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    heading.current?.focus()
  }, [step])

  const set = <K extends keyof EnquiryDraft>(key: K, value: EnquiryDraft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }))
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }))
  }

  const next = () => {
    const found = validateStep(step, draft)
    setErrors(found)
    if (Object.keys(found).length === 0) setStep((s) => Math.min(3, s + 1))
  }

  const message = useMemo(() => (validateAll(draft) ? '' : buildMessage(draft)), [draft])
  const waUrl = useMemo(() => (message ? buildWhatsAppUrl(contact.whatsappNumber, message) : null), [message, contact.whatsappNumber])
  const mailto = useMemo(() => (message ? buildMailto(contact.email, message, draft.businessName) : `mailto:${contact.email}`), [message, contact.email, draft.businessName])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message)
      setCopied('done')
    } catch {
      // Clipboard API blocked (insecure context, permissions): select the text so Ctrl/Cmd+C works.
      const el = document.getElementById(`${uid}-message`)
      if (el) {
        const range = document.createRange()
        range.selectNodeContents(el)
        const sel = window.getSelection()
        sel?.removeAllRanges()
        sel?.addRange(range)
      }
      setCopied('failed')
    }
  }

  const fieldId = (name: string) => `${uid}-${name}`
  const err = (key: keyof EnquiryDraft) => (errors[key] ? <p id={`${fieldId(key)}-err`} className="s-error mt-2" role="alert">{errors[key]}</p> : null)
  const aria = (key: keyof EnquiryDraft) => ({ 'aria-invalid': errors[key] ? true : undefined, 'aria-describedby': errors[key] ? `${fieldId(key)}-err` : undefined })

  return (
    <div className="s-glass p-6 md:p-8" data-enquiry>
      <ol className="mb-8 flex gap-2" aria-label="Progress">
        {STEP_LABELS.map((label, i) => (
          <li key={label} className="flex-1" aria-current={i === step ? 'step' : undefined}>
            <span className="block h-1 rounded-full" style={{ background: i <= step ? 'var(--color-mint)' : 'var(--color-void-line)' }} />
            <span className={`mt-2 block text-[0.68rem] uppercase tracking-[0.12em] font-mono ${i === step ? 'text-mint' : 'text-studio-muted'}`}>
              {i + 1} · {label}
            </span>
          </li>
        ))}
      </ol>

      {step === 0 && (
        <div className="studio-swap">
          <Heading ref={heading} tabIndex={-1} className="font-display text-[clamp(1.7rem,3vw,2.3rem)] leading-tight text-studio-ink outline-none">
            What do you need?
          </Heading>
          <div role="radiogroup" aria-label="Service" className="mt-6 grid gap-3 sm:grid-cols-2">
            {SERVICE_OPTIONS.map((o) => (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={draft.service === o.id}
                onClick={() => set('service', o.id)}
                className="s-chip !min-h-[4rem] !flex-col !items-start !rounded-md !px-4 !py-3 text-left"
              >
                <span className="font-medium">{o.label}</span>
                <span className="text-[0.8rem] text-studio-muted">{o.hint}</span>
              </button>
            ))}
          </div>
          {err('service')}
        </div>
      )}

      {step === 1 && (
        <div className="studio-swap">
          <Heading ref={heading} tabIndex={-1} className="font-display text-[clamp(1.7rem,3vw,2.3rem)] leading-tight text-studio-ink outline-none">
            Tell us about the business.
          </Heading>
          <div className="mt-6 grid gap-5">
            <div>
              <label htmlFor={fieldId('biz')} className="mb-2 block text-sm text-studio-ink">Business name</label>
              <input id={fieldId('biz')} className="s-field" value={draft.businessName} maxLength={CAPS.businessName} autoComplete="organization" onChange={(e) => set('businessName', e.target.value)} {...aria('businessName')} />
              {err('businessName')}
            </div>
            <div>
              <label htmlFor={fieldId('cat')} className="mb-2 block text-sm text-studio-ink">Business category</label>
              <select id={fieldId('cat')} className="s-field" value={draft.category} onChange={(e) => set('category', e.target.value)} {...aria('category')}>
                <option value="">Choose one</option>
                {CATEGORY_OPTIONS.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              {err('category')}
            </div>
            <div>
              <label htmlFor={fieldId('web')} className="mb-2 block text-sm text-studio-ink">
                Existing website <span className="text-studio-muted">(optional)</span>
              </label>
              <input id={fieldId('web')} className="s-field" inputMode="url" autoComplete="url" placeholder="example.com" value={draft.website} maxLength={CAPS.website} onChange={(e) => set('website', e.target.value)} {...aria('website')} />
              {err('website')}
            </div>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="studio-swap">
          <Heading ref={heading} tabIndex={-1} className="font-display text-[clamp(1.7rem,3vw,2.3rem)] leading-tight text-studio-ink outline-none">
            What should the site do?
          </Heading>
          <div className="mt-6 grid gap-5">
            <div>
              <label htmlFor={fieldId('need')} className="mb-1 block text-sm text-studio-ink">What does the customer need?</label>
              <p id={`${fieldId('need')}-hint`} className="mb-2 text-[0.8rem] text-studio-muted">
                Write 1 or 2 short lines about what the website should do. For example: “A website for my dental clinic with our treatments, timings and an appointment button.”
              </p>
              <textarea id={fieldId('need')} className="s-field min-h-28" rows={4} maxLength={CAPS.need} placeholder="A website for my cafe with the menu and a table-booking button" value={draft.need} onChange={(e) => set('need', e.target.value)} {...aria('need')} />
              {err('need')}
            </div>
            <div>
              <p id={fieldId('obj')} className="mb-2 text-sm text-studio-ink">What is the main objective?</p>
              <div role="radiogroup" aria-labelledby={fieldId('obj')} className="flex flex-wrap gap-2">
                {OBJECTIVE_OPTIONS.map((o) => (
                  <button key={o} type="button" role="radio" aria-checked={draft.objective === o} className="s-chip" onClick={() => set('objective', o)}>
                    {o}
                  </button>
                ))}
              </div>
              {err('objective')}
            </div>
            <div>
              <label htmlFor={fieldId('extra')} className="mb-2 block text-sm text-studio-ink">
                Additional requirements <span className="text-studio-muted">(optional)</span>
              </label>
              <textarea id={fieldId('extra')} className="s-field min-h-20" rows={3} maxLength={CAPS.extra} value={draft.extra} onChange={(e) => set('extra', e.target.value)} />
            </div>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="studio-swap">
          <Heading ref={heading} tabIndex={-1} className="font-display text-[clamp(1.7rem,3vw,2.3rem)] leading-tight text-studio-ink outline-none">
            Your message is ready.
          </Heading>
          <p className="s-muted mt-2 text-[0.95rem]">
            This opens WhatsApp with the message below already written. <strong className="font-medium text-studio-ink">Nothing is sent until you press Send inside WhatsApp</strong>, and you can edit it there first.
          </p>

          <div className="mt-5">
            <label htmlFor={fieldId('name')} className="mb-2 block text-sm text-studio-ink">
              Your name <span className="text-studio-muted">(optional, added to the greeting)</span>
            </label>
            <input id={fieldId('name')} className="s-field" autoComplete="name" value={draft.yourName} maxLength={CAPS.yourName} onChange={(e) => set('yourName', e.target.value)} />
          </div>

          <pre id={`${uid}-message`} className="mt-5 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-md border border-void-line bg-black/30 p-4 font-mono text-[0.8rem] leading-relaxed text-studio-ink" tabIndex={0} aria-label="Message preview">
            {message}
          </pre>

          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {waUrl ? (
              <a href={waUrl} target="_blank" rel="noopener noreferrer" className="s-btn s-btn--primary sm:col-span-2" data-testid="whatsapp-cta">
                Open WhatsApp <span aria-hidden="true">→</span>
              </a>
            ) : (
              <p className="s-error sm:col-span-2" role="status" data-testid="whatsapp-unavailable">
                WhatsApp is not available on this site right now. Use email or phone below.
              </p>
            )}
            <button type="button" className="s-btn s-btn--ghost" onClick={copy}>
              Copy message
            </button>
            <a href={mailto} className="s-btn s-btn--ghost" data-testid="email-fallback">
              Email it instead
            </a>
          </div>
          <p className="mt-3 min-h-6 text-sm text-mint" role="status" aria-live="polite">
            {copied === 'done' && 'Copied. Paste it into any chat or email.'}
            {copied === 'failed' && 'Could not copy automatically. The message is selected: press Ctrl+C (or Cmd+C).'}
          </p>
          <p className="s-muted text-sm">
            Prefer to talk?{' '}
            <a href={contact.phoneHref} className="text-studio-ink underline underline-offset-4">
              Call {contact.phone}
            </a>
            .
          </p>
        </div>
      )}

      <div className="mt-8 flex items-center justify-between gap-3">
        <button type="button" className="s-btn s-btn--ghost" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>
          Back
        </button>
        {step < 3 ? (
          <button type="button" className="s-btn s-btn--primary" onClick={next}>
            {step === 2 ? 'Review message' : 'Continue'} <span aria-hidden="true">→</span>
          </button>
        ) : (
          <button type="button" className="s-btn s-btn--ghost" onClick={() => { setDraft(EMPTY_DRAFT); setErrors({}); setCopied('idle'); setStep(0) }}>
            Start again
          </button>
        )}
      </div>
    </div>
  )
}
