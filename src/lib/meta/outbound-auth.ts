/**
 * Caller authentication for Meta API routes.
 *
 * Two separate server-to-server bearer credentials:
 * - META_OUTBOUND_API_KEY for state-changing operations (send, publish,
 *   comment reply, DM), which act with the business account's authority.
 * - META_EVENTS_API_KEY for read-only operations (event polling, Instagram
 *   account reads, integration health).
 *
 * A valid Meta access token inside the server is NOT proof that the caller is
 * authorised, so every Meta route requires one of these keys.
 *
 * Fail closed: without the configured key the route answers 503, never 200.
 * Credentials are only accepted in the Authorization header, never a query
 * parameter. Both values are hashed before comparison so the check is
 * constant-time and fixed-length.
 */
import { createHash, timingSafeEqual } from 'node:crypto'

export type OutboundAuth =
  | { ok: true }
  | { ok: false; status: 401 | 503; message: string }

/** Constant-time string comparison over fixed-length digests. */
export function constantTimeEqual(a: string, b: string): boolean {
  const left = createHash('sha256').update(a).digest()
  const right = createHash('sha256').update(b).digest()
  return timingSafeEqual(left, right)
}

function authorizeBearer(
  request: Request,
  expected: string | undefined,
  missingMessage: string,
): OutboundAuth {
  if (!expected) {
    return { ok: false, status: 503, message: missingMessage }
  }

  const header = request.headers.get('authorization')
  if (!header || !/^Bearer .+$/i.test(header)) {
    return { ok: false, status: 401, message: 'Unauthorized' }
  }

  const provided = header.slice(7).trim()
  if (!provided || !constantTimeEqual(provided, expected)) {
    return { ok: false, status: 401, message: 'Unauthorized' }
  }

  return { ok: true }
}

/** State-changing Meta operations: WhatsApp send, Instagram publish/comment/DM. */
export function authorizeOutbound(request: Request): OutboundAuth {
  return authorizeBearer(
    request,
    process.env.META_OUTBOUND_API_KEY,
    'Service Unavailable: outbound not configured',
  )
}

/**
 * Independent WhatsApp outbound kill switch. Fail closed: only the exact
 * value `true` in WHATSAPP_ALLOW_OUTBOUND permits sending. Missing, blank,
 * `false`, or any other value disables outbound WhatsApp messages. This is
 * separate from bearer authentication and from credential presence, so a
 * leaked/configured credential alone cannot send.
 */
export function whatsappOutboundAllowed(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.WHATSAPP_ALLOW_OUTBOUND === 'true'
}

/** Read-only Meta data access: event polling, Instagram reads, health. */
export function authorizeRead(request: Request): OutboundAuth {
  return authorizeBearer(
    request,
    process.env.META_EVENTS_API_KEY,
    'Service Unavailable: read access not configured',
  )
}
