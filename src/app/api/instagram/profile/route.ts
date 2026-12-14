/**
 * Instagram account profile retrieval.
 *
 * Route: GET /api/instagram/profile
 *
 * Requires a stored long-lived access token (instagram_tokens table) and
 * META_ENCRYPTION_KEY. Returns 503 when not configured.
 *
 * Server-only: token never leaves the server.
 */
import { NextResponse } from 'next/server'
import { getProfile } from '@/lib/instagram/api'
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

  const result = await getProfile(tokenStore, accountId)
  if (!result.ok) {
    if (result.reason === 'not_configured') return plain('Not configured', 503)
    return plain(`Upstream error: ${result.status}`, result.status)
  }

  return NextResponse.json(result.data)
}
