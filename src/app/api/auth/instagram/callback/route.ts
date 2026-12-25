/**
 * Instagram OAuth 2.0 (Unified Login) callback.
 *
 * Verifies the browser-bound state cookie, atomically consumes the one-time
 * state (durable table, migration 0004), exchanges the authorization code for
 * a system-user access token (SUAT), inspects the token, discovers the
 * Instagram professional account(s), and stores the SUAT encrypted at rest
 * with expiry derived from Meta's response (or null if not reported).
 *
 * Route: GET /api/auth/instagram/callback?code=...&state=...&error=...
 *
 * Server-only env:
 *   META_APP_ID, META_APP_SECRET
 *   INSTAGRAM_CONFIG_ID
 *   META_ENCRYPTION_KEY (at-rest token encryption)
 *   DATABASE_URL (Neon, Preview + Development only)
 */
import { NextResponse } from 'next/server'
import {
  computeTokenExpiry,
  exchangeCodeForToken,
  discoverInstagramAccounts,
  selectInstagramAccount,
  verifyState,
} from '@/lib/instagram/oauth'
import {
  OAUTH_STATE_COOKIE,
  consumeOAuthState,
  hashState,
  readCookie,
} from '@/lib/instagram/oauth-state'
import { resolveInstagramQuery, saveToken } from '@/lib/instagram/token-store'
import { expectedInstagramUsername } from '@/lib/instagram/config'
import { checkRateLimit, clientIpKey } from '@/lib/meta/rate-limit'
import { encrypt } from '@/lib/meta/crypto'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function plain(body: string, status: number) {
  return new NextResponse(body, {
    status,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  })
}

/** Every callback answer clears the browser-bound state cookie. */
function respond(body: string, status: number) {
  const response = plain(body, status)
  response.cookies.set(OAUTH_STATE_COOKIE, '', {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/api/auth/instagram',
    maxAge: 0,
  })
  return response
}

export async function GET(request: Request) {
  const limit = await checkRateLimit(`ig-oauth-callback:${clientIpKey(request.headers)}`, 30, 60_000)
  if (limit.unavailable) return respond('Service Unavailable', 503)
  if (limit.limited) return respond('Too Many Requests', 429)

  const url = new URL(request.url)
  if (url.searchParams.get('error')) return respond('OAuth cancelled', 400)

  const code = url.searchParams.get('code')
  const state = url.searchParams.get('state')
  if (!code || !state) return respond('Missing code or state', 400)

  // CSRF: the callback must come from the browser that started the flow.
  const bound = readCookie(request.headers.get('cookie'), OAUTH_STATE_COOKIE)
  if (!bound || !verifyState(bound, hashState(state))) {
    return respond('Forbidden', 403)
  }

  const encryptionKey = process.env.META_ENCRYPTION_KEY
  const query = resolveInstagramQuery()
  if (!query || !encryptionKey) {
    return respond('Service Unavailable: OAuth state store not configured', 503)
  }

  // Account identity is mandatory (fail closed): without a configured
  // expected username no account may be linked. Checked before the state
  // is consumed so a configuration fix within the state TTL can retry.
  const expectedUsername = expectedInstagramUsername()
  if (!expectedUsername) {
    return respond('Service Unavailable: INSTAGRAM_EXPECTED_USERNAME is not configured', 503)
  }

  let stored: { redirectUri: string } | null
  try {
    stored = await consumeOAuthState(query, state)
  } catch {
    return respond('Service Unavailable', 503)
  }
  if (!stored) return respond('Invalid or expired state', 403)

  try {
    // Exchange code for system-user access token (SUAT) and inspect it
    const tokenExchange = await exchangeCodeForToken(code, stored.redirectUri)

    // Discover Instagram professional accounts assigned to this token
    const accounts = await discoverInstagramAccounts(tokenExchange.accessToken)
    const selection = selectInstagramAccount(accounts, expectedUsername)
    if (!selection.ok) {
      return respond(
        selection.reason === 'mismatch'
          ? 'The connected account does not match INSTAGRAM_EXPECTED_USERNAME. Connect the configured account again.'
          : selection.reason === 'unconfigured'
            ? 'Service Unavailable: INSTAGRAM_EXPECTED_USERNAME is not configured'
            : 'No Instagram professional account assigned to this token. Select one in the Meta login dialog and connect again.',
        selection.reason === 'unconfigured' ? 503 : 400,
      )
    }
    const selectedAccount = selection.account

    const encryptedToken = encrypt(tokenExchange.accessToken, encryptionKey)
    const expiresAt = computeTokenExpiry(tokenExchange.expiresIn)

    // Store the SUAT with its Unified Login metadata.
    await saveToken(query, {
      accountId: selectedAccount.id,
      username: selectedAccount.username,
      encryptedToken,
      tokenType: 'system_user',
      expiresAt,
      configId: tokenExchange.configId,
      clientBusinessId: tokenExchange.clientBusinessId,
      accountIds: accounts.map((account) => account.id),
    })

    const response = NextResponse.json({
      ok: true,
      accountId: selectedAccount.id,
      username: selectedAccount.username,
      scopes: tokenExchange.scopes,
      configId: tokenExchange.configId,
      clientBusinessId: tokenExchange.clientBusinessId,
      accountIds: accounts.map((account) => account.id),
    })
    // Clear the browser-bound state cookie on success
    response.cookies.set(OAUTH_STATE_COOKIE, '', {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/api/auth/instagram',
      maxAge: 0,
    })
    return response
  } catch {
    // Never surface provider/transport error text to the browser: Meta
    // error descriptions can carry request detail (and this flow handled
    // tokens/secrets). The status alone is the contract.
    return respond('Token exchange failed', 500)
  }
}