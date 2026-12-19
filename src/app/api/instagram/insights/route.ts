/**
 * Instagram account and media insights.
 *
 * Route: GET /api/instagram/insights?object_id=<media-id-or-empty-for-account>
 *
 * Requires a stored long-lived access token with instagram_manage_insights.
 * Returns 503 when not configured.
 */
import { NextResponse } from 'next/server'
import {
  ACCOUNT_INSIGHT_METRICS,
  MEDIA_INSIGHT_METRICS,
  getAccountInsights,
  getMediaInsights,
} from '@/lib/instagram/api'
import { authorizeRead } from '@/lib/meta/outbound-auth'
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
  const objectId = url.searchParams.get('object_id') || undefined
  const range: { since?: number; until?: number } = {}
  for (const key of ['since', 'until'] as const) {
    const value = url.searchParams.get(key)
    if (value === null) continue
    if (!/^\d+$/.test(value)) return plain(`Bad Request: invalid ${key}`, 400)
    const parsed = Number(value)
    if (!Number.isSafeInteger(parsed)) return plain(`Bad Request: invalid ${key}`, 400)
    range[key] = parsed
  }
  if (range.since !== undefined && range.until !== undefined && range.since > range.until) {
    return plain('Bad Request: since must not be later than until', 400)
  }

  const result = objectId
    ? await getMediaInsights(tokenStore, accountId, objectId, MEDIA_INSIGHT_METRICS)
    : await getAccountInsights(
        tokenStore,
        accountId,
        ACCOUNT_INSIGHT_METRICS,
        Object.keys(range).length > 0 ? range : undefined,
      )
  if (!result.ok) {
    if (result.reason === 'not_configured') return plain('Not configured', 503)
    return plain(`Upstream error: ${result.status}`, result.status)
  }

  return NextResponse.json(result.data)
}
