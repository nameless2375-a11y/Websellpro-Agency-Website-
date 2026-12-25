/**
 * Instagram comment retrieval and replies.
 *
 * Route: GET /api/instagram/comments?media_id=<id>   — retrieve comments
 * Route: POST /api/instagram/comments                — reply to a comment
 *   Body: { comment_id: string, message: string }
 *
 * Requires instagram_manage_comments permission. Returns 503 when not configured.
 */
import { NextResponse } from 'next/server'
import { getComments, replyToComment } from '@/lib/instagram/api'
import { authorizeOutbound, authorizeRead } from '@/lib/meta/outbound-auth'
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



export async function GET(request: Request) {
  const auth = authorizeRead(request)
  if (!auth.ok) return plain(auth.message, auth.status)

  const encryptionKey = process.env.META_ENCRYPTION_KEY
  if (!encryptionKey) return plain('Service Unavailable: encryption not configured', 503)

  const context = await resolveInstagramTokenContext()
  if (!context) return plain('Not configured: no Instagram token stored', 503)
  const { accountId, tokenStore } = context
  const url = new URL(request.url)
  const mediaId = url.searchParams.get('media_id')
  if (!mediaId) return plain('Bad Request: media_id required', 400)
  const result = await getComments(tokenStore, accountId, mediaId)
  if (!result.ok) {
    if (result.reason === 'not_configured') return plain('Not configured', 503)
    return plain(`Upstream error: ${result.status}`, result.status)
  }

  return NextResponse.json(result.data)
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

  const commentId = typeof body.comment_id === 'string' ? body.comment_id : ''
  const message = typeof body.message === 'string' ? body.message.trim() : ''
  if (!commentId) return plain('Bad Request: comment_id required', 400)
  if (!message || message.length > 1000) return plain('Bad Request: invalid message', 400)

  const result = await replyToComment(tokenStore, accountId, commentId, message)
  if (!result.ok) {
    if (result.reason === 'not_configured') return plain('Not configured', 503)
    return plain(`Upstream error: ${result.status}`, result.status)
  }

  return NextResponse.json({ ok: true, data: result.data })
}
