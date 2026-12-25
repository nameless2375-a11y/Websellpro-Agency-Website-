/**
 * Instagram OAuth 2.0 (Unified Login) authorization start.
 *
 * Validates the redirect URI, generates a one-time CSRF state,
 * persists it in the durable `instagram_oauth_states` table
 * (migration 0004), binds the flow to this browser with an HttpOnly cookie,
 * and redirects to Facebook Login for Business dialog.
 *
 * Route: GET /api/auth/instagram/start?redirect_uri=<callback-url>
 *
 * Server-only env: META_APP_ID, INSTAGRAM_CONFIG_ID, DATABASE_URL,
 * META_ENCRYPTION_KEY, optional INSTAGRAM_REDIRECT_URI (pins the exact callback).
 */
import { NextResponse } from 'next/server'
import { oauthStart, validateRedirectUri } from '@/lib/instagram/oauth'
import {
  OAUTH_STATE_COOKIE,
  OAUTH_STATE_TTL_MS,
  hashState,
  saveOAuthState,
} from '@/lib/instagram/oauth-state'
import { resolveInstagramQuery } from '@/lib/instagram/token-store'
import { expectedInstagramUsername } from '@/lib/instagram/config'
import { checkRateLimit, clientIpKey } from '@/lib/meta/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function plain(body: string, status: number) {
  return new NextResponse(body, {
    status,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  })
}

export async function GET(request: Request) {
  // Public endpoint that writes a DB row: shared limit per IP (fail closed
  // when the shared rate-limit store is unavailable).
  const limit = await checkRateLimit(`ig-oauth-start:${clientIpKey(request.headers)}`, 10, 60_000)
  if (limit.unavailable) return plain('Service Unavailable', 503)
  if (limit.limited) {
    return new NextResponse('Too Many Requests', {
      status: 429,
      headers: {
        'content-type': 'text/plain; charset=utf-8',
        'cache-control': 'no-store',
        'retry-after': String(Math.ceil(limit.retryAfterMs / 1000)),
      },
    })
  }

  const url = new URL(request.url)
  const rawRedirectUri = url.searchParams.get('redirect_uri')
  if (!rawRedirectUri) return plain('Bad Request: redirect_uri required', 400)

  const redirectUri = validateRedirectUri(
    rawRedirectUri,
    url.origin,
    process.env.INSTAGRAM_REDIRECT_URI,
  )
  if (!redirectUri) return plain('Bad Request: invalid redirect_uri', 400)

  const encryptionKey = process.env.META_ENCRYPTION_KEY
  const query = resolveInstagramQuery()
  if (!query || !encryptionKey) {
    return plain('Service Unavailable: OAuth state store not configured', 503)
  }
  // Fail closed before starting a flow that could never bind an account.
  if (!expectedInstagramUsername()) {
    return plain('Service Unavailable: INSTAGRAM_EXPECTED_USERNAME is not configured', 503)
  }

  try {
    const { authorizeUrl, state } = oauthStart(redirectUri)

    await saveOAuthState(query, { state, redirectUri })

    const response = NextResponse.redirect(authorizeUrl)
    const localHost = url.hostname === 'localhost' || url.hostname === '127.0.0.1'
    response.cookies.set(OAUTH_STATE_COOKIE, hashState(state), {
      httpOnly: true,
      // Secure everywhere outside localhost, even if the request arrived over HTTP.
      secure: url.protocol === 'https:' || !localHost,
      sameSite: 'lax',
      path: '/api/auth/instagram',
      maxAge: OAUTH_STATE_TTL_MS / 1000,
    })
    return response
  } catch {
    return plain('Service Unavailable: Instagram OAuth not configured', 503)
  }
}