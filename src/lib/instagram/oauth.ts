/**
 * Instagram OAuth 2.0 (Unified Login) authorization-code flow.
 *
 * Pure functions plus a redirect helper. No tokens are logged, no secrets
 * are returned to the browser. The state parameter provides CSRF protection;
 * the caller stores it in a one-time cookie/session and verifies it on
 * callback.
 *
 * Required env (server-only, never NEXT_PUBLIC_):
 *   META_APP_ID            Meta app id (canonical for Unified Login)
 *   META_APP_SECRET        Meta app secret (canonical for Unified Login)
 *   INSTAGRAM_CONFIG_ID    Unified Login configuration ID (not secret)
 *   INSTAGRAM_REDIRECT_URI must exactly match the value in Meta App Dashboard
 *
 * Instagram Graph API version: v27.0
 * Docs: https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import {
  GRAPH_BASE,
  instagramConfigId,
  metaAppId,
  metaAppSecret,
  normalizeInstagramUsername,
} from './config'

const FACEBOOK_AUTHORIZE = 'https://www.facebook.com/dialog/oauth'
const FACEBOOK_TOKEN = `${GRAPH_BASE}/oauth/access_token`

/** Unified Login permission family (instagram_* scopes). */
export const INSTAGRAM_SCOPES = [
  'instagram_basic',
  'instagram_manage_insights',
  'instagram_manage_messages',
  'instagram_content_publish',
  'instagram_manage_comments',
] as const

export type InstagramScope = (typeof INSTAGRAM_SCOPES)[number]

export interface OAuthStartResult {
  authorizeUrl: string
  state: string
}

/** Generates the Unified Login authorization URL with a CSRF state.
 *  No PKCE (code_verifier/code_challenge) - Unified Login does not use it.
 *  No scope parameter - permissions are controlled by the Meta configuration (config_id).
 */
export function oauthStart(redirectUri: string): OAuthStartResult {
  const appId = metaAppId()
  const configId = instagramConfigId()
  if (!appId) throw new Error('META_APP_ID is not configured')
  if (!configId) throw new Error('INSTAGRAM_CONFIG_ID is not configured')

  const state = randomBytes(32).toString('hex')

  const params = new URLSearchParams({
    client_id: appId,
    config_id: configId,
    redirect_uri: redirectUri,
    response_type: 'code',
    state,
    // prompt=login shows both Facebook and Instagram login choices (optional but recommended)
    prompt: 'login',
  })

  return {
    authorizeUrl: `${FACEBOOK_AUTHORIZE}?${params.toString()}`,
    state,
  }
}

export interface TokenExchange {
  accessToken: string
  tokenType: string
  /** Seconds until expiry as reported by Meta, or null when not reported. */
  expiresIn: number | null
  /** The Instagram professional account ID (from /me/assigned_instagram_accounts). */
  instagramAccountId: string
  /** Scopes granted by Meta for this token (from debug_token). */
  scopes: string[]
  /** The Unified Login configuration ID. */
  configId: string
  /** The client business ID from /me?fields=client_business_id. */
  clientBusinessId: string | null
}

/**
 * Meta returns `expires_in` in seconds. Missing means unknown (null), never a
 * guessed lifetime; a present value must be a positive whole number or the
 * response is treated as malformed.
 */
export function parseExpiresIn(value: unknown): number | null {
  if (value === undefined || value === null) return null
  const seconds = typeof value === 'number' ? value : Number(value)
  if (!Number.isInteger(seconds) || seconds <= 0) {
    throw new Error('Malformed expires_in in Meta token response')
  }
  return seconds
}

/** Deterministic expiry date: null when Meta did not state a lifetime. */
export function computeTokenExpiry(expiresIn: number | null, now = new Date()): Date | null {
  if (expiresIn === null || expiresIn <= 0) return null
  return new Date(now.getTime() + expiresIn * 1000)
}

/**
 * Exchanges an authorization code for a system-user access token (SUAT).
 * Unified Login: GET https://graph.facebook.com/v27.0/oauth/access_token
 * with client_id, client_secret, redirect_uri, code.
 * No PKCE verifier. Returns system-user token directly (no short-lived -> long-lived exchange).
 */
export async function exchangeCodeForToken(
  code: string,
  redirectUri: string,
): Promise<TokenExchange> {
  const appId = metaAppId()
  const appSecret = metaAppSecret()
  const configId = instagramConfigId()
  if (!appId || !appSecret) throw new Error('Meta OAuth credentials not configured (META_APP_ID, META_APP_SECRET)')
  if (!configId) throw new Error('INSTAGRAM_CONFIG_ID is not configured')

  const tokenUrl = `${FACEBOOK_TOKEN}?${new URLSearchParams({
    client_id: appId,
    client_secret: appSecret,
    redirect_uri: redirectUri,
    code,
  }).toString()}`

  const response = await fetch(tokenUrl, {
    method: 'GET',
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
  })

  if (!response.ok) throw new Error(`Token exchange failed: HTTP ${response.status}`)

  const data = (await response.json()) as {
    access_token?: string
    token_type?: string
    expires_in?: number
    error?: string
    error_description?: string
  }

  if (data.error || !data.access_token) {
    throw new Error(`Token exchange rejected: ${data.error_description ?? data.error ?? 'unknown'}`)
  }

  const accessToken = data.access_token
  const expiresIn = parseExpiresIn(data.expires_in)

  // Inspect the token to get granted scopes and verify it belongs to this app
  const debugUrl = `${GRAPH_BASE}/debug_token?${new URLSearchParams({
    input_token: accessToken,
    access_token: `${appId}|${appSecret}`,
  }).toString()}`

  const debugResponse = await fetch(debugUrl, {
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
  })

  if (!debugResponse.ok) throw new Error(`Token inspection failed: HTTP ${debugResponse.status}`)

  const debugData = (await debugResponse.json()) as {
    data?: {
      app_id?: string
      type?: string
      is_valid?: boolean
      scopes?: string[]
      expires_at?: number
      data_access_expires_at?: number
    }
    error?: { message?: string }
  }

  if (debugData.error || !debugData.data?.is_valid) {
    throw new Error(`Token validation failed: ${debugData.error?.message ?? 'invalid token'}`)
  }

  if (String(debugData.data.app_id ?? '') !== String(appId)) {
    throw new Error('Token was issued to a different Meta app')
  }

  const grantedScopes = (debugData.data.scopes ?? []).map(String)

  // Verify instagram_basic is granted (required for account discovery)
  if (!grantedScopes.includes('instagram_basic')) {
    throw new Error('instagram_basic permission was not granted. Add it to the Meta configuration and connect again.')
  }

  // Discover the client business ID
  let clientBusinessId: string | null = null
  try {
    const bizUrl = `${GRAPH_BASE}/me?${new URLSearchParams({
      fields: 'client_business_id',
      access_token: accessToken,
    }).toString()}`

    const bizResponse = await fetch(bizUrl, {
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    })

    if (bizResponse.ok) {
      const bizData = (await bizResponse.json()) as { client_business_id?: string }
      clientBusinessId = bizData.client_business_id ?? null
    }
  } catch {
    // Non-fatal - client business ID is optional for storage
    clientBusinessId = null
  }

  return {
    accessToken,
    tokenType: data.token_type ?? 'Bearer',
    expiresIn,
    instagramAccountId: '', // Will be populated after account discovery
    scopes: grantedScopes,
    configId,
    clientBusinessId,
  }
}

/** Hard cap on account-discovery pages (Meta pages are small; this prevents a loop). */
const MAX_ACCOUNT_PAGES = 10

/**
 * Discovers every Instagram professional account assigned to the system-user
 * token, following Meta's cursor pagination (a client can share more accounts
 * than fit on one page, and the expected account must not be missed).
 * GET /me/assigned_instagram_accounts?fields=id,username[&after=<cursor>]
 */
export async function discoverInstagramAccounts(
  accessToken: string,
): Promise<Array<{ id: string; username: string }>> {
  const accounts: Array<{ id: string; username: string }> = []
  let after: string | null = null

  for (let page = 0; page < MAX_ACCOUNT_PAGES; page += 1) {
    const params = new URLSearchParams({ fields: 'id,username', access_token: accessToken })
    if (after) params.set('after', after)
    const url = `${GRAPH_BASE}/me/assigned_instagram_accounts?${params.toString()}`

    const response = await fetch(url, {
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    })

    if (!response.ok) throw new Error(`Account discovery failed: HTTP ${response.status}`)

    const data = (await response.json()) as {
      data?: Array<{ id: string; username: string }>
      paging?: { cursors?: { after?: string } }
      error?: { message?: string }
    }

    if (data.error) throw new Error(`Account discovery error: ${data.error.message}`)

    const items = data.data ?? []
    accounts.push(...items)

    const nextAfter = data.paging?.cursors?.after
    if (items.length === 0 || !nextAfter || nextAfter === after) break
    after = nextAfter
  }

  return accounts
}

/**
 * Picks the account the founder configured. The expected username is
 * MANDATORY (fail closed): a missing/blank INSTAGRAM_EXPECTED_USERNAME
 * rejects every account, and only an exact normalized match (trim, `@`
 * stripped, case-insensitive) is accepted. Accounts Meta reports with a
 * missing id or username can never match.
 */
export function selectInstagramAccount(
  accounts: Array<{ id: string; username: string }>,
  expectedUsername?: string,
):
  | { ok: true; account: { id: string; username: string } }
  | { ok: false; reason: 'none' | 'mismatch' | 'unconfigured' } {
  const wanted = normalizeInstagramUsername(expectedUsername)
  if (!wanted) return { ok: false, reason: 'unconfigured' }
  const usable = accounts.filter(
    (account) =>
      account &&
      typeof account.id === 'string' &&
      account.id.trim().length > 0 &&
      normalizeInstagramUsername(account.username).length > 0,
  )
  if (usable.length === 0) return { ok: false, reason: 'none' }
  const match = usable.find(
    (account) => normalizeInstagramUsername(account.username) === wanted,
  )
  return match ? { ok: true, account: match } : { ok: false, reason: 'mismatch' }
}

/** Verifies a received state value matches the expected one (constant-time, any length). */
export function verifyState(received: string | null, expected: string): boolean {
  if (!received) return false
  const left = createHash('sha256').update(received).digest()
  const right = createHash('sha256').update(expected).digest()
  return timingSafeEqual(left, right)
}

/**
 * Validates the OAuth redirect URI before it is stored and sent to Meta.
 *
 * Meta requires the token-exchange redirect_uri to equal the authorize one.
 * When INSTAGRAM_REDIRECT_URI is configured, only that exact URI is accepted.
 * Otherwise the URI must be HTTPS (HTTP only for localhost), have no query or
 * fragment, point at this app's callback path and share the request origin, so
 * the start endpoint cannot be used as an open redirect.
 *
 * Returns the normalised URI, or null when it is not acceptable.
 */
export function validateRedirectUri(
  value: string,
  requestOrigin: string,
  configured?: string,
): string | null {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return null
  }
  if (url.search || url.hash) return null

  const isLocal = url.hostname === 'localhost' || url.hostname === '127.0.0.1'
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && isLocal)) return null

  if (configured) {
    let expected: URL
    try {
      expected = new URL(configured)
    } catch {
      return null
    }
    return url.toString() === expected.toString() ? url.toString() : null
  }

  if (url.pathname !== '/api/auth/instagram/callback') return null
  if (url.origin !== requestOrigin) return null
  return url.toString()
}