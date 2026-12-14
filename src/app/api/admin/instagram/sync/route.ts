/**
 * Founder-triggered analytics collection.
 * Founder gate: middleware (Basic auth) on /api/admin/instagram/*.
 */
import { NextResponse } from 'next/server'
import { collectAnalytics } from '@/lib/instagram/analytics'
import { resolveInstagramQuery, resolveInstagramTokenContext } from '@/lib/instagram/token-store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST() {
  const context = await resolveInstagramTokenContext()
  const query = resolveInstagramQuery()
  if (!context || !query) {
    return NextResponse.json(
      { ok: false, error: 'No Instagram account is connected' },
      { status: 503 },
    )
  }

  const result = await collectAnalytics({
    accountId: context.accountId,
    tokenStore: context.tokenStore,
    query,
  })

  return NextResponse.json(result, { status: result.ok ? 200 : 502 })
}
