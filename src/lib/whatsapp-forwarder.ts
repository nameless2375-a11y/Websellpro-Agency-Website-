/**
 * Downstream forwarding for validated WhatsApp webhook events (n8n / WAIOS).
 *
 * Optional: with WHATSAPP_FORWARDING_URL unset, events are only stored in the
 * durable inbox. When it is set, every validated event is POSTed as JSON,
 * signed with WHATSAPP_FORWARDING_SECRET (HMAC-SHA256) and carrying its dedupe
 * key as the idempotency key, so a retried delivery is discarded by the
 * receiver instead of being processed twice.
 *
 * Server-only: this reads server environment variables and must never be
 * imported from client code.
 */
import { createHmac } from 'node:crypto'
import type { NormalisedWhatsAppEvent } from './whatsapp-webhook'

/** A slow receiver must not hold Meta's delivery open; Meta retries after a failure. */
export const FORWARD_TIMEOUT_MS = 5_000

/** The shortest secret we accept for signing forwarded events. */
export const MIN_FORWARDING_SECRET_LENGTH = 32

export interface WhatsAppForwarder {
  url: string
  secret: string
}

export type ForwarderResolution =
  | { status: 'disabled' }
  | { status: 'ready'; forwarder: WhatsAppForwarder }
  | { status: 'misconfigured' }

/**
 * HTTPS only, except a plain-HTTP localhost target for local n8n development.
 * Anything else is a configuration error, never silently skipped.
 */
function isAllowedForwardingUrl(value: string): boolean {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return false
  }
  if (url.protocol === 'https:') return true
  return url.protocol === 'http:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1')
}

/**
 * Reads the forwarding configuration from the server environment.
 *
 * `disabled` is a valid state (receive-and-store only). A URL without a usable
 * secret, or an insecure/invalid URL, is `misconfigured`: the caller must fail
 * closed rather than acknowledge events that will never be processed.
 */
export function resolveWhatsAppForwarder(): ForwarderResolution {
  const url = process.env.WHATSAPP_FORWARDING_URL
  if (!url) return { status: 'disabled' }

  const secret = process.env.WHATSAPP_FORWARDING_SECRET
  if (!secret || secret.length < MIN_FORWARDING_SECRET_LENGTH) return { status: 'misconfigured' }
  if (!isAllowedForwardingUrl(url)) return { status: 'misconfigured' }

  return { status: 'ready', forwarder: { url, secret } }
}

/** Stable JSON envelope for the receiver; `id` is the same key the inbox dedupes on. */
export function buildForwardedEventBody(event: NormalisedWhatsAppEvent): string {
  return JSON.stringify({
    source: 'whatsapp-cloud-api',
    version: 1,
    id: event.dedupeKey,
    type: event.eventType,
    field: event.field,
    wabaId: event.wabaId,
    phoneNumberId: event.phoneNumberId,
    objectId: event.objectId,
    status: event.status,
    timestamp: event.providerTimestamp,
    payload: event.payload,
  })
}

export function signForwardedEvent(body: string, secret: string): string {
  return `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`
}

/**
 * Delivers one event. Returns false on any non-2xx answer, network error or
 * timeout; the caller then answers 503 so Meta retries. The receiver MUST
 * treat `x-websellpro-event-id` as an idempotency key: retries resend the same
 * events by design, because the inbox cannot know whether a failed forward
 * actually reached the receiver.
 */
export async function forwardWhatsAppEvent(
  event: NormalisedWhatsAppEvent,
  forwarder: WhatsAppForwarder,
): Promise<boolean> {
  const body = buildForwardedEventBody(event)
  try {
    const response = await fetch(forwarder.url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-websellpro-event-id': event.dedupeKey,
        'x-websellpro-signature': signForwardedEvent(body, forwarder.secret),
      },
      body,
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(FORWARD_TIMEOUT_MS),
    })
    return response.ok
  } catch {
    return false
  }
}
