import { NextResponse } from 'next/server'
import {
  MAX_WEBHOOK_BODY_BYTES,
  constantTimeEqual,
  matchesExpectedWhatsAppAccount,
  parseWebhookPayload,
  resolveExpectedWhatsAppAccount,
  verifySignature,
} from '@/lib/whatsapp-webhook'
import { resolveWhatsAppEventStore } from '@/lib/whatsapp-event-store'
import { forwardWhatsAppEvent, resolveWhatsAppForwarder } from '@/lib/whatsapp-forwarder'

/**
 * Meta WhatsApp Cloud API webhook.
 *
 * GET  is Meta's verification handshake: echo hub.challenge when
 *      hub.mode=subscribe and hub.verify_token matches META_WHATSAPP_VERIFY_TOKEN.
 * POST is event delivery: verify X-Hub-Signature-256 (HMAC-SHA256 over the raw
 *      bytes with META_APP_SECRET), validate the envelope, persist every event
 *      idempotently, forward them when configured, and only then answer 200.
 *
 * Server-only env:
 *   META_WHATSAPP_VERIFY_TOKEN  chosen secret, also entered in the Meta dashboard
 *   META_APP_SECRET            Meta app secret used to sign deliveries
 *   DATABASE_URL               Neon Postgres (Vercel Marketplace integration)
 *   WHATSAPP_FORWARDING_URL    optional downstream receiver (n8n / WAIOS)
 *   WHATSAPP_FORWARDING_SECRET shared secret used to sign forwarded events
 *
 * Every event must be durably stored in Neon before 200 is returned; without a
 * configured store or when persistence fails, the route answers 503 (fail closed).
 * When forwarding is configured, a failed forward also answers 503 so Meta
 * retries; the receiver dedupes by the `x-websellpro-event-id` idempotency key.
 */
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const plain = (body: string, status: number, headers?: Record<string, string>) =>
  new NextResponse(body, {
    status,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', ...headers },
  })

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const mode = params.get('hub.mode')
  const token = params.get('hub.verify_token')
  const challenge = params.get('hub.challenge')
  const expected = process.env.META_WHATSAPP_VERIFY_TOKEN

  // Missing configuration, wrong mode or missing values are all the same refusal:
  // say nothing about which check failed.
  if (mode !== 'subscribe' || !token || !challenge || !expected) return plain('Forbidden', 403)
  if (!constantTimeEqual(token, expected)) return plain('Forbidden', 403)

  return plain(challenge, 200)
}

export async function POST(request: Request) {
  const appSecret = process.env.META_APP_SECRET
  if (!appSecret) return plain('Service Unavailable', 503)

  const declared = Number(request.headers.get('content-length') ?? Number.NaN)
  if (Number.isFinite(declared) && declared > MAX_WEBHOOK_BODY_BYTES) {
    return plain('Payload Too Large', 413)
  }

  let raw: Buffer
  try {
    raw = Buffer.from(await request.arrayBuffer())
  } catch {
    return plain('Bad Request', 400)
  }
  if (raw.byteLength === 0) return plain('Bad Request', 400)
  if (raw.byteLength > MAX_WEBHOOK_BODY_BYTES) return plain('Payload Too Large', 413)

  // Signature is checked on the raw bytes, before any parsing.
  if (!verifySignature(raw, request.headers.get('x-hub-signature-256'), appSecret)) {
    return plain('Forbidden', 403)
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(raw.toString('utf8'))
  } catch {
    return plain('Bad Request', 400)
  }

  const result = parseWebhookPayload(parsed)
  if (!result.ok) return plain('Bad Request', 400)

  // Account binding: fail closed when identifiers are missing, and reject the
  // whole delivery on any mismatch before storage, forwarding or automation.
  const expectedAccount = resolveExpectedWhatsAppAccount()
  if (!expectedAccount) {
    console.error('[whatsapp] webhook rejected: expected account identifiers are not configured')
    return plain('Service Unavailable', 503)
  }
  if (!matchesExpectedWhatsAppAccount(result.events, expectedAccount)) {
    console.error('[whatsapp] webhook rejected: account mismatch')
    return plain('Forbidden', 403)
  }

  const store = resolveWhatsAppEventStore()
  if (!store) {
    // Fixed message only: never the payload, phone number, message text or ids.
    console.error('[whatsapp] event not stored: no durable event store configured')
    return plain('Service Unavailable', 503)
  }

  const receivedAt = new Date()
  try {
    for (const event of result.events) {
      // 'duplicate' means a previous delivery was already accepted: still a success.
      await store.insertIfAbsent(event, receivedAt)
    }
  } catch {
    console.error('[whatsapp] event not stored: durable store failed')
    return plain('Service Unavailable', 503)
  }

  // Forwarding is optional; when configured, a failure is not acknowledged.
  // Every event is forwarded, including ones the inbox already had: a duplicate
  // may be the retry of a delivery whose forward failed, and the receiver
  // discards repeats by `x-websellpro-event-id`.
  const forwarding = resolveWhatsAppForwarder()
  if (forwarding.status === 'misconfigured') {
    console.error('[whatsapp] events stored but not forwarded: forwarding is misconfigured')
    return plain('Service Unavailable', 503)
  }
  if (forwarding.status === 'ready') {
    for (const event of result.events) {
      if (!(await forwardWhatsAppEvent(event, forwarding.forwarder))) {
        console.error('[whatsapp] events stored but not forwarded: downstream failed')
        return plain('Service Unavailable', 503)
      }
    }
  }

  return plain('OK', 200)
}
