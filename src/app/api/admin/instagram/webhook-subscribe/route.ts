/**
 * Subscribes the connected Instagram account to this app's webhook fields.
 * A Meta-side configuration change (needs the founder-held token), but it
 * sends nothing to customers.
 * Founder gate: middleware on /api/admin/instagram/*.
 */
import { NextResponse } from 'next/server'
import { subscribeWebhook } from '@/lib/instagram/api'
import { resolveInstagramTokenContext } from '@/lib/instagram/token-store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Fields this integration persists (see the webhook parser). */
const ALLOWED_FIELDS = new Set([
  'comments',
  'live_comments',
  'mentions',
  'messages',
  'message_reactions',
  'messaging_seen',
  'messaging_postbacks',
  'messaging_referrals',
])

export async function POST(request: Request) {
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

  const requested = Array.isArray(body.fields) ? body.fields : []
  const fields = requested.filter(
    (field): field is string => typeof field === 'string' && ALLOWED_FIELDS.has(field),
  )
  if (fields.length === 0) {
    return NextResponse.json(
      { ok: false, error: `fields must include at least one of: ${[...ALLOWED_FIELDS].join(', ')}` },
      { status: 400 },
    )
  }

  const result = await subscribeWebhook(context.tokenStore, context.accountId, fields)
  if (!result.ok) {
    return NextResponse.json(
      { ok: false, error: result.reason === 'not_configured' ? 'Token not configured' : result.message },
      { status: result.reason === 'not_configured' ? 503 : 502 },
    )
  }

  return NextResponse.json({ ok: true, fields, data: result.data })
}
