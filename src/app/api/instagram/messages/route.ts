/**
 * Instagram Direct Messaging.
 *
 * Route: POST /api/instagram/messages
 * Body: { recipient_id: string, message: string }
 *
 * Policy-compliant: replies are only sent in response to a user-initiated
 * message (within the 24-hour response window). The sender must initiate.
 *
 * Returns 503 when not configured or when outbound messaging is not yet
 * approved by the founder.
 */
import { NextResponse } from 'next/server'
import { sendMessage } from '@/lib/instagram/api'
import { authorizeOutbound } from '@/lib/meta/outbound-auth'
import { outboundAllowed } from '@/lib/instagram/config'
import { resolveInstagramTokenContext } from '@/lib/instagram/token-store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function plain(body: string, status: number) {
  return new NextResponse(body, {
    status,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  })
}



export async function POST(request: Request) {
  const auth = authorizeOutbound(request)
  if (!auth.ok) return plain(auth.message, auth.status)
  if (!outboundAllowed()) {
    return plain('Forbidden: Instagram outbound actions are disabled pending founder approval', 403)
  }

  const encryptionKey = process.env.META_ENCRYPTION_KEY
  if (!encryptionKey) return plain('Service Unavailable: encryption not configured', 503)

  const context = await resolveInstagramTokenContext()
  if (!context) return plain('Not configured: no Instagram token stored', 503)
  const { accountId, tokenStore } = context

  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return plain('Bad Request', 400)
  }
  if (!body || typeof body !== 'object') return plain('Bad Request', 400)

  const recipientId = typeof body.recipient_id === 'string' ? body.recipient_id : ''
  const message = typeof body.message === 'string' ? body.message.trim() : ''
  if (!recipientId) return plain('Bad Request: recipient_id required', 400)
  // Meta's messaging limit is 1000 UTF-8 bytes, not characters.
  if (!message || Buffer.byteLength(message, 'utf8') > 1000) {
    return plain('Bad Request: invalid message', 400)
  }

  const result = await sendMessage(tokenStore, accountId, recipientId, message)
  if (!result.ok) {
    if (result.reason === 'not_configured') return plain('Not configured', 503)
    return plain(`Upstream error: ${result.status}`, result.status)
  }

  return NextResponse.json({ ok: true, data: result.data })
}
