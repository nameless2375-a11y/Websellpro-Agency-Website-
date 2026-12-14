/**
 * Founder-dashboard publishing. Same idempotency ledger and Graph calls as
 * POST /api/instagram/publish, authenticated by the founder gate (middleware)
 * instead of the machine bearer key, and still blocked unless
 * INSTAGRAM_ALLOW_OUTBOUND=true.
 */
import { NextResponse } from 'next/server'
import { outboundAllowed } from '@/lib/instagram/config'
import { publishIdempotent } from '@/lib/instagram/publishing'
import { resolveInstagramQuery, resolveInstagramTokenContext } from '@/lib/instagram/token-store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  if (!outboundAllowed()) {
    return NextResponse.json(
      { ok: false, error: 'Outbound actions are disabled pending founder approval' },
      { status: 403 },
    )
  }

  const context = await resolveInstagramTokenContext()
  const query = resolveInstagramQuery()
  if (!context || !query) {
    return NextResponse.json({ ok: false, error: 'No Instagram account is connected' }, { status: 503 })
  }

  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON' }, { status: 400 })
  }

  const outcome = await publishIdempotent({
    query,
    accountId: context.accountId,
    tokenStore: context.tokenStore,
    idempotencyKey: (request.headers.get('idempotency-key') ?? '').trim(),
    body,
  })

  return NextResponse.json(outcome.payload, { status: outcome.status })
}
