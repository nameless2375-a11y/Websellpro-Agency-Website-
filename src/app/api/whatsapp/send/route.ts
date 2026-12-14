/**
 * Optional outbound WhatsApp messaging via the Meta Graph API.
 *
 * Disabled until the founder configures META_WHATSAPP_ACCESS_TOKEN and
 * META_WHATSAPP_PHONE_NUMBER_ID and approves outbound messaging. The route
 * fails closed (HTTP 503) when credentials are absent — no messages are ever
 * sent without explicit credentials and founder approval.
 *
 * Server-only env (never NEXT_PUBLIC_, never committed):
 *   META_WHATSAPP_ACCESS_TOKEN   system-user access token for sending
 *   META_WHATSAPP_PHONE_NUMBER_ID   phone number to send from
 *   META_WHATSAPP_BUSINESS_ACCOUNT_ID   where required by the API
 *
 * Route: POST /api/whatsapp/send
 * Body: { to: string, text: string, type?: 'text' }
 */
import { NextResponse } from 'next/server'
import { authorizeOutbound, whatsappOutboundAllowed } from '@/lib/meta/outbound-auth'
import { checkRateLimit, clientIpKey } from '@/lib/meta/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const GRAPH_BASE = 'https://graph.facebook.com/v22.0'

type SendRequest = {
  to: string
  text: string
  type?: 'text'
}

function plain(body: string, status: number) {
  return new NextResponse(body, {
    status,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  })
}

export async function POST(request: Request) {
  // Per-instance rate limit (see lib/meta/rate-limit limitation note).
  const limit = checkRateLimit(`whatsapp-send:${clientIpKey(request.headers)}`, 30, 60_000)
  if (limit.limited) {
    return new NextResponse('Too Many Requests', {
      status: 429,
      headers: {
        'content-type': 'text/plain; charset=utf-8',
        'cache-control': 'no-store',
        'retry-after': String(Math.ceil(limit.retryAfterMs / 1000)),
      },
    })
  }

  const auth = authorizeOutbound(request)
  if (!auth.ok) return plain(auth.message, auth.status)

  // Independent fail-closed kill switch: credentials + bearer alone must
  // never send. Only WHATSAPP_ALLOW_OUTBOUND=true permits outbound.
  if (!whatsappOutboundAllowed()) {
    return plain('Forbidden: outbound WhatsApp messaging is disabled', 403)
  }

  const accessToken = process.env.META_WHATSAPP_ACCESS_TOKEN
  const phoneNumberId = process.env.META_WHATSAPP_PHONE_NUMBER_ID

  if (!accessToken || !phoneNumberId) {
    return plain('Service Unavailable: outbound messaging not configured', 503)
  }

  let body: SendRequest
  try {
    body = (await request.json()) as SendRequest
  } catch {
    return plain('Bad Request', 400)
  }
  if (!body || typeof body !== 'object') return plain('Bad Request', 400)

  const to = String(body.to ?? '').replace(/\D/g, '')
  const text = typeof body.text === 'string' ? body.text.trim() : ''
  if (!to || to.length < 8 || to.length > 15) return plain('Bad Request: invalid recipient', 400)
  if (!text || text.length > 4096) return plain('Bad Request: invalid message', 400)

  const url = `${GRAPH_BASE}/${phoneNumberId}/messages`
  const payload = {
    messaging_product: 'whatsapp',
    to,
    type: body.type ?? 'text',
    text: { body: text },
  }

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    })

    if (!response.ok) {
      return plain('Bad Gateway: upstream failed', 502)
    }

    return NextResponse.json({ ok: true })
  } catch {
    return plain('Service Unavailable: upstream unreachable', 503)
  }
}
