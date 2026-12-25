/**
 * Founder-dashboard reply to a public comment. Still blocked unless
 * INSTAGRAM_ALLOW_OUTBOUND=true.
 */
import { NextResponse } from 'next/server'
import { replyToComment } from '@/lib/instagram/api'
import { outboundAllowed } from '@/lib/instagram/config'
import { resolveInstagramTokenContext } from '@/lib/instagram/token-store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  if (!outboundAllowed()) {
    return NextResponse.json(
      { ok: false, error: 'Replies are disabled pending founder approval' },
      { status: 403 },
    )
  }

  const context = await resolveInstagramTokenContext()
  if (!context) {
    return NextResponse.json({ ok: false, error: 'No Instagram account is connected' }, { status: 503 })
  }

  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON' }, { status: 400 })
  }

  const commentId = typeof body.comment_id === 'string' ? body.comment_id.trim() : ''
  const message = typeof body.message === 'string' ? body.message.trim() : ''
  if (!commentId) return NextResponse.json({ ok: false, error: 'comment_id is required' }, { status: 400 })
  if (!message || message.length > 1000) {
    return NextResponse.json({ ok: false, error: 'message is required (max 1000 chars)' }, { status: 400 })
  }

  const result = await replyToComment(context.tokenStore, context.accountId, commentId, message)
  if (!result.ok) {
    return NextResponse.json(
      { ok: false, error: result.reason === 'not_configured' ? 'Token not configured' : result.message },
      { status: result.reason === 'not_configured' ? 503 : 502 },
    )
  }

  return NextResponse.json({ ok: true, data: result.data })
}
