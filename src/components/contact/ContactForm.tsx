'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { readAttribution } from '@/lib/attribution'
import { track, trackOnce } from '@/lib/analytics'
import { BUDGET_OPTIONS, BUSINESS_CATEGORIES, newSubmissionId } from '@/lib/enquiry'
import { cn } from '@/lib/utils'

/**
 * The written enquiry. Posts to /api/contact with the same payload keys as before:
 * server validation, honeypot, timing check, rate limit and idempotent retries are unchanged.
 *
 * Package and budget guidance is appended to the existing `message` value so no new API key is
 * introduced. There is deliberately no WhatsApp or other direct-contact action here — that
 * experience lives on its own page at /whatsapp.
 */
const ATTEMPTS = 3
const ATTEMPT_TIMEOUT_MS = 10000
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

type Outcome =
  | { kind: 'sent' }
  | { kind: 'failed'; status: number | 'network'; code?: string }

const REQUIRED_MESSAGE: Record<string, string> = {
  name: 'Add your name so we know who we are replying to.',
  email: 'Add an email address we can reply to.',
  message: 'Tell us in a sentence or two what the site has to do.',
  consent: 'Please agree before we can use these details to reply.',
}

export default function ContactForm({ packageInterest }: { packageInterest?: string } = {}) {
  const router = useRouter()
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [retrying, setRetrying] = useState(false)
  const [fallback, setFallback] = useState<{ reason: string; reference: string } | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  // One request in flight ever: a second click or Enter in the same tick sees this ref.
  const inFlight = useRef(false)
  const redirectTimer = useRef<number | undefined>(undefined)
  const alertRef = useRef<HTMLDivElement>(null)
  const mountedAt = useRef(Date.now())
  // The id belongs to one specific message. Editing an answer changes the fingerprint and gets a fresh id.
  const submission = useRef<{ id: string; fingerprint: string } | null>(null)

  useEffect(() => () => window.clearTimeout(redirectTimer.current), [])

  useEffect(() => {
    if (fallback) alertRef.current?.focus()
  }, [fallback])

  async function attempt(payload: Record<string, unknown>): Promise<Outcome> {
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), ATTEMPT_TIMEOUT_MS)
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      })
      if (res.ok) return { kind: 'sent' }
      let code: string | undefined
      try {
        const body = await res.json()
        code = body.code as string | undefined
      } catch {
        // Response body not JSON or no code field.
      }
      return { kind: 'failed', status: res.status, code }
    } catch {
      return { kind: 'failed', status: 'network' }
    } finally {
      window.clearTimeout(timeout)
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (inFlight.current) return
    inFlight.current = true
    setFallback(null)
    setRetrying(false)
    setState('sending')

    const form = e.currentTarget
    const value = (name: string) =>
      (form.elements.namedItem(name) as HTMLInputElement | null)?.value ?? ''
    const fields = {
      name: value('name'),
      email: value('email'),
      phone: value('phone'),
      company: value('company'),
      category: value('category'),
      service: value('service'),
      message: value('message'),
    }
    const budget = value('budget')

    const fingerprint = JSON.stringify({ ...fields, budget, packageInterest })
    if (submission.current?.fingerprint !== fingerprint) {
      submission.current = { id: newSubmissionId(), fingerprint }
    }
    const id = submission.current.id

    const context = [
      packageInterest ? `Package interest: ${packageInterest}` : '',
      budget ? `Budget: ${budget}` : '',
    ].filter(Boolean)
    const message = [...context, fields.message].join('\n\n')

    const payload = {
      ...fields,
      message,
      website: value('website'),
      consent: (form.elements.namedItem('consent') as HTMLInputElement | null)?.checked === true,
      submissionId: id,
      elapsedMs: Date.now() - mountedAt.current,
      ...readAttribution(),
    }

    const TRANSIENT_CODES = new Set([
      'network',
      'timeout',
      'http_500',
      'http_502',
      'http_503',
      'http_504',
      'not_json',
      'rejected_busy',
      'rejected_no_sheet',
      'rejected_internal',
      'rejected_verify',
    ])

    let outcome: Outcome = { kind: 'failed', status: 'network' }
    for (let i = 0; i < ATTEMPTS; i++) {
      outcome = await attempt(payload)
      const isTransient =
        outcome.kind === 'failed' &&
        (outcome.status === 'network' || (outcome.code && TRANSIENT_CODES.has(outcome.code)))
      if (outcome.kind === 'sent' || !isTransient || i === ATTEMPTS - 1) break
      setRetrying(true)
      await sleep(1200 * (i + 1))
    }

    if (outcome.kind === 'sent') {
      try {
        sessionStorage.setItem('wsp-last-ref', id)
      } catch {
        /* the thank-you page just omits the reference */
      }
      track('generate_lead')
      setRetrying(false)
      setState('sent')
      redirectTimer.current = window.setTimeout(() => router.push('/thank-you'), 700)
      return
    }

    const { status } = outcome
    track('contact_form_fail', { reason: String(status) })
    setFallback({
      reason:
        status === 429
          ? 'That’s a few messages in a short time, so the form is paused for a few minutes.'
          : status === 400
            ? 'Please check your details and message, then try again.'
            : 'The form couldn’t deliver your message just now.',
      reference: id,
    })
    inFlight.current = false
    setRetrying(false)
    setState('idle')
  }

  /** Show why the browser blocked a field instead of leaving only its native bubble. */
  function handleInvalid(e: React.FormEvent<HTMLInputElement | HTMLTextAreaElement>) {
    e.preventDefault()
    const el = e.currentTarget
    const name = el.name
    const message = el.validity.valueMissing
      ? (REQUIRED_MESSAGE[name] ?? 'This field is required.')
      : el.validity.typeMismatch && name === 'email'
        ? 'That email address looks incomplete. Use the form name@example.com.'
        : el.validationMessage
    setErrors((prev) => ({ ...prev, [name]: message }))
  }

  const clearError = (name: string) =>
    setErrors((prev) => {
      if (!prev[name]) return prev
      const next = { ...prev }
      delete next[name]
      return next
    })

  const errorFor = (name: string) =>
    errors[name] ? (
      <p id={`${name}-error`} role="alert" className="mt-2 text-small text-signal">
        {errors[name]}
      </p>
    ) : null

  const describedBy = (name: string, hintId?: string) =>
    [hintId, errors[name] ? `${name}-error` : null].filter(Boolean).join(' ') || undefined

  const field =
    'mt-2 w-full rounded-md border border-rule bg-paper-raised px-4 py-3 text-body text-ink placeholder:text-ink-muted/60 transition-[border-color,background-color] duration-[160ms] hover:border-rule-strong focus:border-accent motion-reduce:transition-none'
  const labelClass = 'block text-small font-medium text-ink'
  const requiredMark = " after:ml-0.5 after:text-accent after:content-['*']"
  const optional = <span className="font-normal text-ink-muted">(optional)</span>
  const hintClass = 'mt-2 text-small text-ink-muted'

  return (
    <form
      onSubmit={handleSubmit}
      onFocusCapture={() => trackOnce('contact-form-start', 'contact_form_start')}
      aria-busy={state === 'sending'}
      className="space-y-8"
      data-state={state}
    >
      {packageInterest && (
        <p className="rounded-md border border-rule bg-accent-wash px-4 py-3 text-small text-ink-body">
          You are enquiring about <strong className="font-medium text-ink">{packageInterest}</strong>.
        </p>
      )}

      <fieldset className="border-0 p-0">
        <legend className="text-label font-medium uppercase tracking-[0.16em] text-ink-muted">
          Your details
        </legend>
        <div className="mt-6 space-y-6">
          <div>
            <label htmlFor="name" className={cn(labelClass, requiredMark)}>
              Your name
            </label>
            <input
              id="name"
              name="name"
              type="text"
              autoComplete="name"
              required
              maxLength={120}
              aria-invalid={errors.name ? true : undefined}
              aria-describedby={describedBy('name')}
              onInvalid={handleInvalid}
              onInput={() => clearError('name')}
              className={cn(field, errors.name && 'border-signal')}
            />
            {errorFor('name')}
          </div>

          <div className="grid gap-6 sm:grid-cols-2">
            <div>
              <label htmlFor="email" className={cn(labelClass, requiredMark)}>
                Email
              </label>
              <input
                id="email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                required
                maxLength={200}
                aria-invalid={errors.email ? true : undefined}
                aria-describedby={describedBy('email', 'email-hint')}
                onInvalid={handleInvalid}
                onInput={() => clearError('email')}
                className={cn(field, errors.email && 'border-signal')}
              />
              <p id="email-hint" className={hintClass}>We reply here.</p>
              {errorFor('email')}
            </div>

            <div>
              <label htmlFor="phone" className={labelClass}>
                Phone number {optional}
              </label>
              <input
                id="phone"
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                maxLength={30}
                aria-describedby="phone-hint"
                className={field}
              />
              <p id="phone-hint" className={hintClass}>
                Include the country code if you are outside India.
              </p>
            </div>
          </div>
        </div>
      </fieldset>

      <fieldset className="border-0 p-0">
        <legend className="text-label font-medium uppercase tracking-[0.16em] text-ink-muted">
          Your project
        </legend>
        <div className="mt-6 space-y-6">
          <div className="grid gap-6 sm:grid-cols-2">
            <div>
              <label htmlFor="company" className={labelClass}>
                Business name {optional}
              </label>
              <input
                id="company"
                name="company"
                type="text"
                autoComplete="organization"
                maxLength={160}
                className={field}
              />
            </div>

            <div>
              <label htmlFor="category" className={labelClass}>
                Type of business {optional}
              </label>
              <select id="category" name="category" defaultValue="" className={field}>
                <option value="">Choose one</option>
                {BUSINESS_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="budget" className={labelClass}>
              Budget range {optional}
            </label>
            <select
              id="budget"
              name="budget"
              defaultValue=""
              aria-describedby="budget-hint"
              className={field}
            >
              <option value="">Choose one</option>
              {BUDGET_OPTIONS.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
            <p id="budget-hint" className={hintClass}>
              A guide only. We confirm the final price after we agree scope.
            </p>
          </div>

          <div>
            <label htmlFor="message" className={cn(labelClass, requiredMark)}>
              What does the site need to do?
            </label>
            <textarea
              id="message"
              name="message"
              rows={5}
              required
              maxLength={5000}
              aria-invalid={errors.message ? true : undefined}
              aria-describedby={describedBy('message', 'message-hint')}
              onInvalid={handleInvalid}
              onInput={() => clearError('message')}
              className={cn(field, errors.message && 'border-signal')}
            />
            <p id="message-hint" className={hintClass}>
              A few sentences is enough: what the business does and the pages you need. Details can
              wait until we have replied.
            </p>
            {errorFor('message')}
          </div>
        </div>
      </fieldset>

      <div className="flex items-start gap-3">
        <input
          id="consent"
          name="consent"
          type="checkbox"
          required
          aria-invalid={errors.consent ? true : undefined}
          aria-describedby={describedBy('consent')}
          onInvalid={handleInvalid}
          onInput={() => clearError('consent')}
          className="consent-check"
        />
        <div>
          <label htmlFor="consent" className="min-h-6 text-small text-ink-body">
            I agree that WebSellPro may use these details to reply to this enquiry. See the{' '}
            <Link href="/privacy-policy" className="text-accent underline underline-offset-4">
              privacy notice
            </Link>
            .
          </label>
          {errorFor('consent')}
        </div>
      </div>

      {/* Honeypot: hidden from people and screen readers; bots fill every field. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="website">Leave this empty</label>
        <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      {fallback && (
        <div
          ref={alertRef}
          tabIndex={-1}
          role="alert"
          className="rounded-md border border-rule bg-paper-raised p-5"
        >
          <p className="text-small text-ink">
            {fallback.reason} Your answers are still here — try again when you are ready.
          </p>
          <p className="mt-2 text-small text-ink-muted">Reference: {fallback.reference}</p>
        </div>
      )}

      <p role="status" className="sr-only">
        {state === 'sending'
          ? retrying
            ? 'Still trying to send your message'
            : 'Sending your message'
          : state === 'sent'
            ? 'Message sent'
            : ''}
      </p>

      <button
        type="submit"
        disabled={state !== 'idle'}
        className="inline-flex min-h-12 min-w-48 items-center justify-center rounded-md bg-accent px-6 text-small font-medium text-paper transition-[background-color,transform] duration-[160ms] ease-out hover:bg-accent-hover active:scale-[0.98] disabled:cursor-default motion-reduce:transition-none motion-reduce:active:scale-100"
      >
        {state === 'idle' && <span key="idle" className="cta-swap">Send message</span>}
        {state === 'sending' && (
          <span key="sending" className="cta-swap inline-flex items-center gap-3">
            <span
              aria-hidden="true"
              className="cta-spinner size-4 rounded-full border-2 border-paper/40 border-t-paper"
            />
            {retrying ? 'Still trying…' : 'Sending…'}
          </span>
        )}
        {state === 'sent' && (
          <span key="sent" className="cta-swap inline-flex items-center gap-3">
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              className="cta-check size-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.25"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 10.5l4 4 8-9" />
            </svg>
            Sent
          </span>
        )}
      </button>
    </form>
  )
}
