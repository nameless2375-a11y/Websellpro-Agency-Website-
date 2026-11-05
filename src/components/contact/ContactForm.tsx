'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { readAttribution } from '@/lib/attribution'
import { track, trackOnce } from '@/lib/analytics'
import { BUSINESS_CATEGORIES, SERVICES_REQUIRED, newSubmissionId } from '@/lib/enquiry'
import { siteConfig } from '@/lib/site'

/**
 * Posts to /api/contact (server validation, honeypot, timing check, rate limit) and moves
 * to /thank-you on success. Success is shown only after the server confirms the enquiry is
 * stored. A failed attempt is retried (same submission id, so a slow first attempt can never
 * become two rows). If it still cannot be stored, the visitor gets the same message prefilled
 * for WhatsApp or email, with the reference id, so a lead is never lost to an error.
 *
 * Real labels, native input types, one field per row. No placeholder-as-label.
 */

const ATTEMPTS = 3
const ATTEMPT_TIMEOUT_MS = 10000
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

type Outcome = { kind: 'sent' } | { kind: 'failed'; status: number | 'network' }

export default function ContactForm() {
  const router = useRouter()
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [retrying, setRetrying] = useState(false)
  const [fallback, setFallback] = useState<{ reason: string; text: string } | null>(null)
  // State updates are asynchronous, so a second click or Enter in the same tick
  // would still see 'idle'. The ref closes that gap: one request in flight, ever.
  const inFlight = useRef(false)
  const redirectTimer = useRef<number | undefined>(undefined)
  const alertRef = useRef<HTMLDivElement>(null)
  const mountedAt = useRef(Date.now())
  // The id belongs to one specific message. Edit the message after a failure and the
  // fingerprint changes, so the edit gets a fresh id instead of being dropped as a repeat.
  const submission = useRef<{ id: string; fingerprint: string } | null>(null)

  useEffect(() => () => window.clearTimeout(redirectTimer.current), [])

  // The submit button disables while sending, which drops keyboard focus. After a
  // failure, put it on the message that explains what happened and what to do.
  useEffect(() => {
    if (fallback) alertRef.current?.focus()
  }, [fallback])

  async function attempt(payload: Record<string, unknown>): Promise<Outcome> {
    // The server gives the spreadsheet 8s; this is the outer limit per attempt so
    // "Sending…" can never hang. A timeout is retried like any other transient failure.
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), ATTEMPT_TIMEOUT_MS)
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      })
      return res.ok ? { kind: 'sent' } : { kind: 'failed', status: res.status }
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

    const fingerprint = JSON.stringify(fields)
    if (submission.current?.fingerprint !== fingerprint) {
      submission.current = { id: newSubmissionId(), fingerprint }
    }
    const id = submission.current.id

    const payload = {
      ...fields,
      website: value('website'),
      consent: (form.elements.namedItem('consent') as HTMLInputElement | null)?.checked === true,
      submissionId: id,
      elapsedMs: Date.now() - mountedAt.current,
      ...readAttribution(),
    }
    const text = `Hi WebSellPro — ${fields.name}${fields.company ? ` (${fields.company})` : ''} here.\n\n${fields.message}\n\nReply to: ${fields.email}\nRef: ${id}`

    let outcome: Outcome = { kind: 'failed', status: 'network' }
    for (let i = 0; i < ATTEMPTS; i++) {
      outcome = await attempt(payload)
      // 400 / 403 / 429 / 503 will not change on a retry; only transient failures do.
      const transient =
        outcome.kind === 'failed' && (outcome.status === 'network' || outcome.status === 502)
      if (outcome.kind === 'sent' || !transient || i === ATTEMPTS - 1) break
      setRetrying(true)
      await sleep(1200 * (i + 1))
    }

    if (outcome.kind === 'sent') {
      // Success is tied to the real response: the server answers ok only once
      // the spreadsheet has confirmed the row. Hold the confirmed state for a
      // beat so the check is seen, then move on; a visitor who asked for
      // reduced motion still sees the (static) confirmation.
      try {
        sessionStorage.setItem('wsp-last-ref', id)
      } catch {
        /* the thank-you page just omits the reference */
      }
      track('contact_form_submit')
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
            ? 'Please check your details and message, then try again — or send it directly:'
            : 'The form couldn’t deliver your message just now.',
      text,
    })
    inFlight.current = false
    setRetrying(false)
    setState('idle')
  }

  const field =
    'mt-2 w-full rounded-md border border-rule bg-paper-raised px-4 py-3 text-body text-ink placeholder:text-ink-muted/60'
  const labelClass = 'block text-small font-medium text-ink'
  const optional = <span className="font-normal text-ink-muted">(optional)</span>
  const waNumber = siteConfig.contact.phoneHref.replace(/\D/g, '')

  return (
    <form
      onSubmit={handleSubmit}
      onFocusCapture={() => trackOnce('contact-form-start', 'contact_form_start')}
      className="space-y-6"
    >
      <div>
        <label htmlFor="name" className={labelClass}>
          Your name
        </label>
        <input id="name" name="name" type="text" autoComplete="name" required maxLength={120} className={field} />
      </div>

      <div>
        <label htmlFor="email" className={labelClass}>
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
          className={field}
        />
      </div>

      <div>
        <label htmlFor="phone" className={labelClass}>
          Phone or WhatsApp number {optional}
        </label>
        <input
          id="phone"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          maxLength={30}
          className={field}
        />
      </div>

      <div>
        <label htmlFor="company" className={labelClass}>
          Business name {optional}
        </label>
        <input id="company" name="company" type="text" autoComplete="organization" maxLength={160} className={field} />
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <label htmlFor="category" className={labelClass}>
            Type of business {optional}
          </label>
          <select id="category" name="category" defaultValue="" className={field}>
            <option value="">Choose one</option>
            {BUSINESS_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="service" className={labelClass}>
            What do you need? {optional}
          </label>
          <select id="service" name="service" defaultValue="" className={field}>
            <option value="">Choose one</option>
            {SERVICES_REQUIRED.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label htmlFor="message" className={labelClass}>
          What does the site need to do?
        </label>
        <textarea id="message" name="message" rows={6} required maxLength={5000} className={field} />
      </div>

      <div className="flex items-start gap-3">
        <input
          id="consent"
          name="consent"
          type="checkbox"
          required
          className="mt-0.5 size-6 shrink-0 accent-[var(--color-accent)]"
        />
        <label htmlFor="consent" className="min-h-6 text-small text-ink-body">
          I agree that WebSellPro may use these details to reply to this enquiry. See the{' '}
          <Link href="/privacy" className="text-accent underline underline-offset-4">
            privacy notice
          </Link>
          .
        </label>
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
          <p className="text-small text-ink">{fallback.reason} Your message is ready to send another way:</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <a
              href={`https://wa.me/${waNumber}?text=${encodeURIComponent(fallback.text)}`}
              className="inline-flex min-h-11 items-center rounded-md bg-accent px-5 text-small font-medium text-paper hover:bg-accent-hover"
            >
              Send on WhatsApp
            </a>
            <a
              href={`mailto:${siteConfig.contact.email}?subject=${encodeURIComponent('Website enquiry')}&body=${encodeURIComponent(fallback.text)}`}
              className="inline-flex min-h-11 items-center rounded-md border border-rule px-5 text-small font-medium text-ink hover:border-ink"
            >
              Send by email
            </a>
          </div>
        </div>
      )}

      {/* Spoken state: the visible label changes, but a button's own text change
          is not reliably announced. */}
      <p role="status" className="sr-only">
        {state === 'sending'
          ? retrying
            ? 'Still trying to send your message'
            : 'Sending your message'
          : state === 'sent'
            ? 'Message sent'
            : ''}
      </p>

      {/* Same footprint in all three states (min-w), so nothing around it moves. */}
      <button
        type="submit"
        disabled={state !== 'idle'}
        className="inline-flex min-h-12 min-w-44 items-center justify-center rounded-md bg-accent px-6 text-small font-medium text-paper transition-[background-color,transform] duration-[160ms] ease-out hover:bg-accent-hover active:scale-[0.98] disabled:cursor-default motion-reduce:transition-none motion-reduce:active:scale-100"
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
