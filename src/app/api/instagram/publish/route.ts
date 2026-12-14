/**
 * Instagram content publishing (two-stage: container + media_publish).
 *
 * Route: POST /api/instagram/publish
 * Header: Idempotency-Key: <8-128 chars, unique per intended post>
 * Body stage 1: { image_url | video_url, media_type?, caption?, ... }
 * Body stage 2: { creation_id: string }
 *
 * Outbound is disabled unless INSTAGRAM_ALLOW_OUTBOUND=true (founder approval)
 * and the caller presents META_OUTBOUND_API_KEY. Idempotency and the Graph
 * calls live in @/lib/instagram/publishing.
 */
import { NextResponse } from 'next/server'
import { authorizeOutbound } from '@/lib/meta/outbound-auth'
import { outboundAllowed } from '@/lib/instagram/config'
import { publishIdempotent } from '@/lib/instagram/publishing'
import { resolveInstagramQuery, resolveInstagramTokenContext } from '@/lib/instagram/token-store'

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
  const query = resolveInstagramQuery()
  if (!context || !query) return plain('Not configured: no Instagram token stored', 503)

  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return plain('Bad Request', 400)
  }
  if (!body || typeof body !== 'object') return plain('Bad Request', 400)

  const outcome = await publishIdempotent({
    query,
    accountId: context.accountId,
    tokenStore: context.tokenStore,
    idempotencyKey: (request.headers.get('idempotency-key') ?? '').trim(),
    body,
  })

  return NextResponse.json(outcome.payload, { status: outcome.status })
}
