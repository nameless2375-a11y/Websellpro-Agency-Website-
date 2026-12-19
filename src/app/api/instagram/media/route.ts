/**
 * Instagram media retrieval.
 *
 * Route: GET /api/instagram/media?limit=25&after=<cursor>
 *
 * Requires a stored long-lived access token. Returns 503 when not configured.
 */
import { NextResponse } from 'next/server'
import { getMedia } from '@/lib/instagram/api'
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
  const rawLimit = url.searchParams.get('limit')
  const parsedLimit = rawLimit === null ? 25 : Number(rawLimit)
  if (!Number.isInteger(parsedLimit)) return plain('Bad Request: invalid limit', 400)
  const limit = Math.min(Math.max(parsedLimit, 1), 100)
  const after = url.searchParams.get('after') || undefined
  if (after && after.length > 512) return plain('Bad Request: invalid cursor', 400)

  const result = await getMedia(tokenStore, accountId, { limit, after })
  if (!result.ok) {
    if (result.reason === 'not_configured') return plain('Not configured', 503)
    return plain(`Upstream error: ${result.status}`, result.status)
  }

  return NextResponse.json(result.data)
}
