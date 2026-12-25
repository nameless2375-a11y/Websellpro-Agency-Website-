import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ query: vi.fn() }))
vi.mock('@neondatabase/serverless', () => ({ neon: () => ({ query: mocks.query }) }))

import { GET } from './route'
import { decrypt } from '@/lib/meta/crypto'
import { OAUTH_STATE_COOKIE, hashState } from '@/lib/instagram/oauth-state'
import { createRateLimitTestStore, type RateLimitTestStore } from '@/lib/meta/rate-limit.test-support'

const KEY = 'd'.repeat(64)
const ENV_KEYS = [
  'DATABASE_URL',
  'META_ENCRYPTION_KEY',
  'META_APP_ID',
  'META_APP_SECRET',
  'INSTAGRAM_CONFIG_ID',
  'INSTAGRAM_EXPECTED_USERNAME',
]
const originalEnv = new Map(ENV_KEYS.map((key) => [key, process.env[key]]))

function setEnv(overrides: Record<string, string | undefined> = {}) {
  const values: Record<string, string> = {
    DATABASE_URL: 'postgresql://synthetic:synthetic@example.invalid/db',
    META_ENCRYPTION_KEY: KEY,
    META_APP_ID: 'synthetic-app-id',
    META_APP_SECRET: 'synthetic-app-secret',
    INSTAGRAM_CONFIG_ID: 'synthetic-config-id',
    INSTAGRAM_EXPECTED_USERNAME: 'websellpro.si',
  }
  for (const key of ENV_KEYS) {
    const value = key in overrides ? overrides[key] : values[key]
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
}

function restoreEnv() {
  for (const key of ENV_KEYS) {
    const value = originalEnv.get(key)
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
}

const fetchMock = vi.fn()

function callback(
  query = 'code=synthetic-code&state=synthetic-state',
  cookie: string | null = `${OAUTH_STATE_COOKIE}=${hashState('synthetic-state')}`,
) {
  const headers: Record<string, string> = {}
  if (cookie !== null) headers.cookie = cookie
  return GET(new Request(`http://localhost/api/auth/instagram/callback?${query}`, { headers }))
}

/**
 * Mock responses for the Unified Login flow:
 * 1. Token exchange: GET /oauth/access_token
 * 2. Token inspection: GET /debug_token
 * 3. Client business ID: GET /me?fields=client_business_id
 * 4. Account discovery: GET /me/assigned_instagram_accounts
 */
function unifiedLoginResponses(
  token: Record<string, unknown> = {
    access_token: 'SUAT_synthetic_token',
    token_type: 'Bearer',
    expires_in: 5184000,
  },
  debug: Record<string, unknown> = {
    data: {
      app_id: 'synthetic-app-id',
      type: 'SYSTEM_USER',
      is_valid: true,
      expires_at: 0,
      data_access_expires_at: 1900000000,
      scopes: ['instagram_basic', 'instagram_manage_insights'],
    },
  },
  biz: Record<string, unknown> = { client_business_id: 'BIZ-777' },
  accounts: Record<string, unknown> = { data: [{ id: 'ig-1', username: 'websellpro.si' }] },
) {
  fetchMock
    .mockResolvedValueOnce({ ok: true, json: async () => token })      // 1. token exchange
    .mockResolvedValueOnce({ ok: true, json: async () => debug })     // 2. debug_token
    .mockResolvedValueOnce({ ok: true, json: async () => biz })       // 3. client business id
    .mockResolvedValueOnce({ ok: true, json: async () => accounts })  // 4. assigned accounts
}

/** State rows returned by the atomic UPDATE, consumed in order. */
let rateStore: RateLimitTestStore

function queueStates(rows: Array<Record<string, unknown> | null>) {
  const queue = [...rows]
  mocks.query.mockImplementation(async (text: string, params: unknown[] = []) => {
    if (String(text).includes('rate_limit_buckets')) return rateStore.query(text, params)
    if (!String(text).includes('UPDATE instagram_oauth_states')) return []
    const next = queue.shift()
    return next ? [next] : []
  })
}

const stateQueries = () =>
  mocks.query.mock.calls.filter(([text]) => String(text).includes('instagram_oauth_states'))

const validStateRow = () => ({
  redirect_uri: 'https://www.websellpro.si/api/auth/instagram/callback',
})

function insertParams(): unknown[] {
  const call = mocks.query.mock.calls.find(([text]) => String(text).includes('INSERT INTO instagram_tokens'))
  if (!call) throw new Error('no token insert happened')
  return call[1] as unknown[]
}

beforeEach(() => {
  setEnv()
  rateStore = createRateLimitTestStore()
  mocks.query.mockReset()
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  queueStates([validStateRow()])
})

afterEach(() => {
  restoreEnv()
  vi.unstubAllGlobals()
})

describe('GET /api/auth/instagram/callback (Unified Login)', () => {
  it('stores the system-user token with its own expiry and Unified Login metadata', async () => {
    unifiedLoginResponses()
    const before = Date.now()

    const response = await callback()

    expect(response.status).toBe(200)
    const params = insertParams()
    expect(params[0]).toBe('ig-1')                    // instagram_account_id
    expect(params[1]).toBe('websellpro.si')           // username
    expect(decrypt(String(params[2]), KEY)).toBe('SUAT_synthetic_token') // access_token_encrypted
    expect(params[3]).toBe('system_user')             // token_type
    expect(params[4]).toBeInstanceOf(Date)            // expires_at
    const expiresAt = (params[4] as Date).getTime()
    expect(expiresAt).toBeGreaterThanOrEqual(before + 5184000 * 1000)
    expect(expiresAt).toBeLessThanOrEqual(Date.now() + 5184000 * 1000)
    expect(params[5]).toBe('synthetic-config-id')     // config_id
    expect(params[6]).toBe('BIZ-777')                 // client_business_id
    expect(params[7]).toBe('ig-1')                    // account_ids (comma-separated)
    // fetch called 4 times: token exchange, debug_token, client_business_id, assigned_accounts
    expect(fetchMock).toHaveBeenCalledTimes(4)

    // Verify token exchange call (URL-encoded redirect_uri)
    const tokenExchangeCall = fetchMock.mock.calls[0]
    expect(tokenExchangeCall[0]).toContain('https://graph.facebook.com/v27.0/oauth/access_token')
    expect(tokenExchangeCall[0]).toContain('client_id=synthetic-app-id')
    expect(tokenExchangeCall[0]).toContain('client_secret=synthetic-app-secret')
    expect(tokenExchangeCall[0]).toContain('redirect_uri=https%3A%2F%2Fwww.websellpro.si%2Fapi%2Fauth%2Finstagram%2Fcallback')
    expect(tokenExchangeCall[0]).toContain('code=synthetic-code')

    // Verify debug_token call
    const debugCall = fetchMock.mock.calls[1]
    expect(debugCall[0]).toContain('https://graph.facebook.com/v27.0/debug_token')
    expect(debugCall[0]).toContain('input_token=SUAT_synthetic_token')
    expect(debugCall[0]).toContain('access_token=synthetic-app-id%7Csynthetic-app-secret')

    // Verify client business ID call
    const bizCall = fetchMock.mock.calls[2]
    expect(bizCall[0]).toContain('https://graph.facebook.com/v27.0/me')
    expect(bizCall[0]).toContain('fields=client_business_id')
    expect(bizCall[0]).toContain('access_token=SUAT_synthetic_token')

    // Verify account discovery call (URL-encoded fields)
    const accountsCall = fetchMock.mock.calls[3]
    expect(accountsCall[0]).toContain('https://graph.facebook.com/v27.0/me/assigned_instagram_accounts')
    expect(accountsCall[0]).toContain('fields=id%2Cusername') // URL-encoded comma
    expect(accountsCall[0]).toContain('access_token=SUAT_synthetic_token')
  })

  it('stores a null expiry when Meta reports no lifetime', async () => {
    unifiedLoginResponses({ access_token: 'SUAT_synthetic_token', token_type: 'Bearer' }) // no expires_in
    const response = await callback()
    expect(response.status).toBe(200)
    expect(insertParams()[4]).toBeNull()
  })

  it('rejects a malformed expires_in instead of guessing', async () => {
    unifiedLoginResponses({ access_token: 'SUAT_synthetic_token', expires_in: -5 })
    const response = await callback()
    expect(response.status).toBe(500)
    expect(mocks.query.mock.calls.some(([text]) => String(text).includes('INSERT INTO instagram_tokens'))).toBe(false)
  })

  it('rejects a token response without an access token', async () => {
    unifiedLoginResponses({}) // no access_token
    const response = await callback()
    expect(response.status).toBe(500)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('rejects a token issued to a different Meta app', async () => {
    unifiedLoginResponses(undefined, { data: { app_id: 'different-app-id', is_valid: true, scopes: ['instagram_basic'] } })
    const response = await callback()
    expect(response.status).toBe(500)
  })

  it('rejects an invalid token', async () => {
    unifiedLoginResponses(undefined, { data: { app_id: 'synthetic-app-id', is_valid: false, scopes: ['instagram_basic'] } })
    const response = await callback()
    expect(response.status).toBe(500)
  })

  it('rejects when instagram_basic permission is not granted', async () => {
    unifiedLoginResponses(undefined, { data: { app_id: 'synthetic-app-id', is_valid: true, scopes: ['instagram_manage_insights'] } })
    const response = await callback()
    expect(response.status).toBe(500)
  })

  it('rejects when no Instagram accounts are assigned', async () => {
    unifiedLoginResponses(undefined, undefined, undefined, { data: [] })
    const response = await callback()
    expect(response.status).toBe(400)
    expect(fetchMock).toHaveBeenCalledTimes(4)
  })

  it('rejects a missing code or state before touching the database', async () => {
    expect((await callback('code=only')).status).toBe(400)
    expect((await callback('state=only')).status).toBe(400)
    expect(stateQueries()).toHaveLength(0)
  })

  it('handles an OAuth error callback', async () => {
    expect((await callback('error=access_denied')).status).toBe(400)
    expect(stateQueries()).toHaveLength(0)
  })

  it('rejects a callback without the browser-bound state cookie', async () => {
    expect((await callback(undefined, null)).status).toBe(403)
    expect(stateQueries()).toHaveLength(0)
  })

  it('rejects a callback whose state cookie does not match', async () => {
    const wrong = `${OAUTH_STATE_COOKIE}=${hashState('another-state')}`
    expect((await callback(undefined, wrong)).status).toBe(403)
    expect(stateQueries()).toHaveLength(0)
  })

  it('clears the state cookie on every answer', async () => {
    unifiedLoginResponses()
    const response = await callback()
    expect(response.headers.get('set-cookie') ?? '').toContain(`${OAUTH_STATE_COOKIE}=;`)
  })

  it.each([
    ['unknown state', []],
    ['expired state', []],
    ['already consumed state', []],
  ])('returns 403 for %s', async (_label, rows) => {
    queueStates(rows)
    const response = await callback()
    expect(response.status).toBe(403)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('is single-use: replaying the same callback is rejected', async () => {
    unifiedLoginResponses()
    queueStates([validStateRow(), null])
    expect((await callback()).status).toBe(200)
    expect((await callback()).status).toBe(403)
    expect(fetchMock).toHaveBeenCalledTimes(4)
  })

  it('returns 500 when the code exchange fails', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 400 })
    const response = await callback()
    expect(response.status).toBe(500)
  })

  it('returns 503 when the state store is not configured', async () => {
    setEnv({ DATABASE_URL: undefined })
    expect((await callback()).status).toBe(503)
  })

  it('returns 503 when encryption is not configured', async () => {
    setEnv({ META_ENCRYPTION_KEY: undefined })
    expect((await callback()).status).toBe(503)
  })

  it('returns 503 when the state lookup fails', async () => {
    mocks.query.mockImplementation(async (text: string, params: unknown[] = []) => {
      if (String(text).includes('rate_limit_buckets')) return rateStore.query(text, params)
      throw new Error('db down')
    })
    expect((await callback()).status).toBe(503)
  })

  it('rate-limits repeated callbacks from one IP through the shared limiter', async () => {
    for (let i = 0; i < 30; i += 1) {
      expect((await callback('code=only')).status).toBe(400)
    }
    expect((await callback('code=only')).status).toBe(429)
  })

  it('fails closed with 503 when the shared rate-limit store fails', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    mocks.query.mockRejectedValue(new Error('shared store down'))
    expect((await callback()).status).toBe(503)
    spy.mockRestore()
  })

  it('returns 500 when debug_token call fails', async () => {
    unifiedLoginResponses(undefined, { ok: false, status: 400, json: async () => ({ error: { message: 'invalid token' } }) })
    const response = await callback()
    expect(response.status).toBe(500)
  })

  it('returns 200 when client business ID call fails (non-fatal)', async () => {
    unifiedLoginResponses(undefined, undefined, { ok: false, status: 400, json: async () => ({ error: { message: 'failed' } }) })
    const response = await callback()
    expect(response.status).toBe(200) // Non-fatal, continues
  })

  it('returns 400 when account discovery call fails', async () => {
    unifiedLoginResponses(undefined, undefined, undefined, { ok: false, status: 400, json: async () => ({ error: { message: 'failed' } }) })
    const response = await callback()
    expect(response.status).toBe(400) // Specific error for no accounts
  })

  it('fails closed with 503 when INSTAGRAM_EXPECTED_USERNAME is not configured', async () => {
    setEnv({ INSTAGRAM_EXPECTED_USERNAME: undefined })
    const response = await callback()
    expect(response.status).toBe(503)
    expect(fetchMock).not.toHaveBeenCalled()
    expect(mocks.query.mock.calls.some(([text]) => String(text).includes('INSERT INTO instagram_tokens'))).toBe(false)
  })

  it('rejects a connected account that is not the expected one and stores nothing', async () => {
    unifiedLoginResponses(undefined, undefined, undefined, { data: [{ id: 'ig-2', username: 'someone.else' }] })
    const response = await callback()
    expect(response.status).toBe(400)
    expect(mocks.query.mock.calls.some(([text]) => String(text).includes('INSERT INTO instagram_tokens'))).toBe(false)
  })

  it('rejects when Meta returns no username for the account', async () => {
    unifiedLoginResponses(undefined, undefined, undefined, { data: [{ id: 'ig-1', username: '' }] })
    const response = await callback()
    expect(response.status).toBe(400)
    expect(mocks.query.mock.calls.some(([text]) => String(text).includes('INSERT INTO instagram_tokens'))).toBe(false)
  })

  it('accepts case/@/whitespace variants of the expected username', async () => {
    setEnv({ INSTAGRAM_EXPECTED_USERNAME: ' @WebSellPro.SI ' })
    unifiedLoginResponses()
    const response = await callback()
    expect(response.status).toBe(200)
    expect(insertParams()[1]).toBe('websellpro.si')
  })

  it('does not leak provider error text in a failed exchange', async () => {
    unifiedLoginResponses({ error: { message: 'bad', }, error_description: 'secret-ish detail synthetic-app-secret' })
    const response = await callback()
    expect(response.status).toBe(500)
    const bodyText = await response.text()
    expect(bodyText).not.toContain('synthetic-app-secret')
    expect(bodyText).not.toContain('secret-ish')
  })
})