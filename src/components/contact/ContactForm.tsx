'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { siteConfig } from '@/lib/site'

/**
 * Posts to /api/contact (server validation, honeypot, rate limit) and moves to
 * /thank-you on success. If the message cannot be delivered, the visitor gets the
 * same message prefilled for WhatsApp or email, so a lead is never lost to an error.
 *
 * Real labels, native input types, one field per row. No placeholder-as-label.
 */
export default function ContactForm() {
  const router = useRouter()
  const [state, setState] = useState<'idle' | 'sending'>('idle')
  const [fallback, setFallback] = useState<{ reason: string; text: string } | null>(null)

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setFallback(null)
    setState('sending')

    const form = e.currentTarget
    const value = (name: string) => (form.elements.namedItem(name) as HTMLInputElement | null)?.value ?? ''
    const data = {
      name: value('name'),
      email: value('email'),
      company: value('company'),
      message: value('message'),
      website: value('website'),
    }
    const text = `Hi WebSellPro — ${data.name}${data.company ? ` (${data.company})` : ''} here.\n\n${data.message}\n\nReply to: ${data.email}`

    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
      if (res.ok) {
        router.push('/thank-you')
        return
      }
      setFallback({
        reason:
          res.status === 429
            ? 'That’s a few messages in a short time, so the form is paused for a few minutes.'
            : res.status === 400
              ? 'Please check your name, email and message, then try again — or send it directly:'
              : 'The form couldn’t deliver your message just now.',
        text,
      })
    } catch {
      setFallback({ reason: 'The form couldn’t deliver your message just now.', text })
    }
    setState('idle')
  }

  const field =
    'mt-2 w-full rounded-md border border-rule bg-paper-raised px-4 py-3 text-body text-ink placeholder:text-ink-muted/60'
  const labelClass = 'block text-small font-medium text-ink'
  const waNumber = siteConfig.contact.phoneHref.replace(/\D/g, '')

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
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
        <label htmlFor="company" className={labelClass}>
          Business name <span className="font-normal text-ink-muted">(optional)</span>
        </label>
        <input id="company" name="company" type="text" autoComplete="organization" maxLength={160} className={field} />
      </div>

      <div>
        <label htmlFor="message" className={labelClass}>
          What does the site need to do?
        </label>
        <textarea id="message" name="message" rows={6} required maxLength={5000} className={field} />
      </div>

      {/* Honeypot: hidden from people and screen readers; bots fill every field. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="website">Leave this empty</label>
        <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      {fallback && (
        <div role="alert" className="rounded-md border border-rule bg-paper-raised p-5">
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

      <button
        type="submit"
        disabled={state === 'sending'}
        className="inline-flex min-h-12 items-center justify-center rounded-md bg-accent px-6 text-small font-medium text-paper transition-colors duration-[160ms] hover:bg-accent-hover disabled:opacity-60 motion-reduce:transition-none"
      >
        {state === 'sending' ? 'Sending…' : 'Send message'}
      </button>
    </form>
  )
}
