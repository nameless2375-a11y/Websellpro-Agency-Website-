/**
 * Instagram webhook endpoint.
 *
 * GET: Meta verification handshake (hub.mode, hub.verify_token, hub.challenge).
 * POST: Raw-body HMAC signature verification, event validation, deduplication
 *       and durable Neon storage.
 *
 * Route: GET/POST /api/webhooks/instagram
 *
 * Server-only env:
 *   META_APP_SECRET        signs deliveries as X-Hub-Signature-256
 *                          (legacy INSTAGRAM_APP_SECRET fallback)
 *   INSTAGRAM_VERIFY_TOKEN  chosen secret, entered in Meta dashboard
 *   DATABASE_URL            Neon Postgres (Preview + Development only)
 */
import { NextResponse } from 'next/server'
import {
  constantTimeEqual,
  verifyHmacSha256,
  MAX_WEBHOOK_BODY_BYTES,
  matchesExpectedInstagramAccount,
  parseInstagramWebhook,
} from '@/lib/instagram/webhook'
import { resolveInstagramEventStore } from '@/lib/instagram/event-store'
import { metaAppSecret } from '@/lib/instagram/config'
import { routeEvent } from '@/lib/instagram/automation'
import { loadExpectedToken, resolveInstagramQuery } from '@/lib/instagram/token-store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function plain(body: string, status: number) {
  return new NextResponse(body, {
    status,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  })
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const mode = params.get('hub.mode')
  const token = params.get('hub.verify_token')
  const challenge = params.get('hub.challenge')
  const expected = process.env.INSTAGRAM_VERIFY_TOKEN

  if (mode !== 'subscribe' || !token || !challenge || !expected) return plain('Forbidden', 403)

  if (!constantTimeEqual(token, expected)) return plain('Forbidden', 403)

  return plain(challenge, 200)
}

export async function POST(request: Request) {
  // Meta signs every delivery with the app secret (X-Hub-Signature-256).
  const appSecret = metaAppSecret()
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

  if (!verifyHmacSha256(raw, request.headers.get('x-hub-signature-256'), appSecret)) {
    return plain('Forbidden', 403)
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(raw.toString('utf8'))
  } catch {
    return plain('Bad Request', 400)
  }

  const result = parseInstagramWebhook(parsed)
  if (!('events' in result)) return plain('Bad Request', 400)

  // Account binding: resolve the stored account bound to
  // INSTAGRAM_EXPECTED_USERNAME. Missing binding fails closed; any event for a
  // different account rejects the whole delivery before storage or automation.
  const query = resolveInstagramQuery()
  if (!query) {
    console.error('[instagram] webhook rejected: account binding store not configured')
    return plain('Service Unavailable', 503)
  }
  let boundAccountId: string
  try {
    const bound = await loadExpectedToken(query)
    if (!bound || !bound.accountId.trim()) {
      console.error('[instagram] webhook rejected: no bound Instagram account configured')
      return plain('Service Unavailable', 503)
    }
    boundAccountId = bound.accountId
  } catch {
    console.error('[instagram] webhook rejected: account binding lookup failed')
    return plain('Service Unavailable', 503)
  }
  if (!matchesExpectedInstagramAccount(result.events, boundAccountId)) {
    console.error('[instagram] webhook rejected: account mismatch')
    return plain('Forbidden', 403)
  }

  const store = resolveInstagramEventStore()
  if (!store) {
    console.error('[instagram] event not stored: no durable event store configured')
    return plain('Service Unavailable', 503)
  }

  const receivedAt = new Date()
  try {
    for (const event of result.events) {
      const outcome = await store.insertIfAbsent(
        {
          dedupeKey: event.dedupeKey,
          eventType: event.eventType,
          field: event.field,
          platform: 'instagram',
          accountId: event.accountId,
          objectId: event.objectId,
          status: null,
          providerTimestamp: event.providerTimestamp,
          payload: event.payload,
        },
        receivedAt,
      )

      // A retried delivery must not run a rule twice; the unique key decides.
      if (outcome === 'inserted' && query) {
        try {
          await routeEvent(query, event)
        } catch {
          console.error('[instagram] automation routing failed for an accepted event')
        }
      }
    }
  } catch {
    console.error('[instagram] event not stored: durable store failed')
    return plain('Service Unavailable', 503)
  }

  return plain('OK', 200)
}
