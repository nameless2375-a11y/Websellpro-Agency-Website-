import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import {
  oauthStart,
  exchangeCodeForToken,
  discoverInstagramAccounts,
  parseExpiresIn,
  computeTokenExpiry,
  validateRedirectUri,
  verifyState,
  selectInstagramAccount,
} from './oauth'
import { normalizeInstagramUsername } from './config'

const ENV_KEYS = ['META_APP_ID', 'META_APP_SECRET', 'INSTAGRAM_CONFIG_ID']
const originalEnv = new Map(ENV_KEYS.map((key) => [key, process.env[key]]))

function setEnv(env: Record<string, string>) {
  for (const key of ENV_KEYS) delete process.env[key]
  Object.assign(process.env, env)
}

function restoreEnv() {
  for (const key of ENV_KEYS) {
    const value = originalEnv.get(key)
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
}

beforeEach(() => setEnv({
  META_APP_ID: '1699373148462943',
  META_APP_SECRET: 'synthetic-app-secret',
  INSTAGRAM_CONFIG_ID: '1839370293985787',
}))
afterEach(() => restoreEnv())

describe('oauthStart (Unified Login)', () => {
  it('generates a Facebook Login for Business authorization URL with config_id, no scope, no PKCE', () => {
    const result = oauthStart('https://www.websellpro.si/api/auth/instagram/callback')
    const url = result.authorizeUrl

    expect(url).toContain('https://www.facebook.com/dialog/oauth')
    expect(url).toContain('client_id=1699373148462943')
    expect(url).toContain('config_id=1839370293985787')
    expect(url).toContain('redirect_uri=')
    expect(url).toContain('response_type=code')
    expect(url).toContain('prompt=login')
    expect(url).not.toContain('scope=')
    expect(url).not.toContain('code_challenge')
    expect(url).not.toContain('code_challenge_method')

    expect(result.state).toMatch(/^[0-9a-f]{64}$/)
    expect(Object.keys(result)).toEqual(['authorizeUrl', 'state']) // no codeVerifier
  })

  it('throws when META_APP_ID is missing', () => {
    delete process.env.META_APP_ID
    expect(() => oauthStart('https://example.com/callback')).toThrow('META_APP_ID')
  })

  it('throws when INSTAGRAM_CONFIG_ID is missing', () => {
    delete process.env.INSTAGRAM_CONFIG_ID
    expect(() => oauthStart('https://example.com/callback')).toThrow('INSTAGRAM_CONFIG_ID')
  })
})

describe('verifyState', () => {
  it('accepts matching state', () => {
    expect(verifyState('abc123', 'abc123')).toBe(true)
  })

  it('rejects null state', () => {
    expect(verifyState(null, 'abc123')).toBe(false)
  })

  it('rejects mismatched state', () => {
    expect(verifyState('wrong', 'right')).toBe(false)
  })

  it('rejects a different-length value without throwing', () => {
    expect(verifyState('short', 'a-much-longer-expected-value')).toBe(false)
  })
})

describe('exchangeCodeForToken (Unified Login)', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('exchanges code for system-user token, inspects it, discovers accounts, returns full result', async () => {
    // 1. Token exchange
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          access_token: 'SUAT_synthetic_token',
          token_type: 'Bearer',
          expires_in: 5184000,
        }),
      })
      // 2. Debug token
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: {
            app_id: '1699373148462943',
            type: 'SYSTEM_USER',
            is_valid: true,
            expires_at: 0,
            data_access_expires_at: 1900000000,
            scopes: ['instagram_basic', 'instagram_manage_insights', 'instagram_manage_messages'],
          },
        }),
      })
      // 3. Client business ID (non-fatal, caught if fails)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ client_business_id: 'BIZ-777' }),
      })

    const result = await exchangeCodeForToken('synthetic-code', 'https://www.websellpro.si/api/auth/instagram/callback')

    expect(fetchMock).toHaveBeenCalledTimes(3) // token exchange, debug_token, client business ID

    // 1. Token exchange call
    const [tokenUrl] = fetchMock.mock.calls[0] as [string]
    expect(tokenUrl).toContain('https://graph.facebook.com/v27.0/oauth/access_token')
    expect(tokenUrl).toContain('client_id=1699373148462943')
    expect(tokenUrl).toContain('client_secret=synthetic-app-secret')
    expect(tokenUrl).toContain('redirect_uri=https%3A%2F%2Fwww.websellpro.si%2Fapi%2Fauth%2Finstagram%2Fcallback')
    expect(tokenUrl).toContain('code=synthetic-code')
    expect(tokenUrl).not.toContain('code_verifier')

    // 2. Debug token call
    const [debugUrl] = fetchMock.mock.calls[1] as [string]
    expect(debugUrl).toContain('https://graph.facebook.com/v27.0/debug_token')
    expect(debugUrl).toContain('input_token=SUAT_synthetic_token')
    expect(debugUrl).toContain('access_token=1699373148462943%7Csynthetic-app-secret')

    // 3. Client business ID call
    const [bizUrl] = fetchMock.mock.calls[2] as [string]
    expect(bizUrl).toContain('https://graph.facebook.com/v27.0/me')
    expect(bizUrl).toContain('fields=client_business_id')
    expect(bizUrl).toContain('access_token=SUAT_synthetic_token')

    // Result
    expect(result.accessToken).toBe('SUAT_synthetic_token')
    expect(result.tokenType).toBe('Bearer')
    expect(result.expiresIn).toBe(5184000)
    expect(result.instagramAccountId).toBe('') // Populated after account discovery (separate call)
    expect(result.scopes).toEqual(['instagram_basic', 'instagram_manage_insights', 'instagram_manage_messages'])
    expect(result.configId).toBe('1839370293985787')
    expect(result.clientBusinessId).toBe('BIZ-777')
  })

  it('throws when token exchange fails', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 400 })
    await expect(
      exchangeCodeForToken('bad-code', 'https://example.com/callback'),
    ).rejects.toThrow('Token exchange failed')
  })

  it('throws when debug_token fails', async () => {
    fetchMock
      .mockResolvedValueOnce({ ok: true, json: async () => ({ access_token: 'token' }) })
      .mockResolvedValueOnce({ ok: false, status: 400 })
    await expect(
      exchangeCodeForToken('code', 'https://example.com/callback'),
    ).rejects.toThrow('Token inspection failed')
  })

  it('throws when token is invalid', async () => {
    fetchMock
      .mockResolvedValueOnce({ ok: true, json: async () => ({ access_token: 'token', expires_in: 3600 }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ data: { is_valid: false } }) })
    await expect(
      exchangeCodeForToken('code', 'https://example.com/callback'),
    ).rejects.toThrow('Token validation failed')
  })

  it('throws when token belongs to different app', async () => {
    fetchMock
      .mockResolvedValueOnce({ ok: true, json: async () => ({ access_token: 'token', expires_in: 3600 }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ data: { app_id: 'different-app', is_valid: true, scopes: ['instagram_basic'] } }) })
    await expect(
      exchangeCodeForToken('code', 'https://example.com/callback'),
    ).rejects.toThrow('Token was issued to a different Meta app')
  })

  it('throws when instagram_basic permission not granted', async () => {
    fetchMock
      .mockResolvedValueOnce({ ok: true, json: async () => ({ access_token: 'token', expires_in: 3600 }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ data: { app_id: '1699373148462943', is_valid: true, scopes: ['instagram_manage_insights'] } }) })
    await expect(
      exchangeCodeForToken('code', 'https://example.com/callback'),
    ).rejects.toThrow('instagram_basic permission was not granted')
  })

  it('handles missing client business ID gracefully (non-fatal)', async () => {
    fetchMock
      .mockResolvedValueOnce({ ok: true, json: async () => ({ access_token: 'token', expires_in: 3600 }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ data: { app_id: '1699373148462943', is_valid: true, scopes: ['instagram_basic'] } }) })
      .mockResolvedValueOnce({ ok: false, status: 400 }) // client business ID fails

    const result = await exchangeCodeForToken('code', 'https://example.com/callback')
    expect(result.clientBusinessId).toBeNull()
  })
})

describe('discoverInstagramAccounts', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('returns assigned Instagram accounts', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        data: [
          { id: '17841234567890123', username: 'websellpro.si' },
          { id: '17841234567890124', username: 'another_account' },
        ],
      }),
    })

    const accounts = await discoverInstagramAccounts('SUAT_token')

    expect(accounts).toEqual([
      { id: '17841234567890123', username: 'websellpro.si' },
      { id: '17841234567890124', username: 'another_account' },
    ])

    const [url] = fetchMock.mock.calls[0] as [string]
    expect(url).toContain('https://graph.facebook.com/v27.0/me/assigned_instagram_accounts')
    expect(url).toContain('fields=id%2Cusername') // URL-encoded comma
    expect(url).toContain('access_token=SUAT_token')
  })

  it('returns empty array when no accounts', async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ data: [] }) })
    const accounts = await discoverInstagramAccounts('token')
    expect(accounts).toEqual([])
  })

  it('follows cursor pagination so a later page is not missed', async () => {
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: [{ id: '17841234567890123', username: 'first_account' }],
          paging: { cursors: { after: 'cursor-1' } },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [{ id: '17841234567890124', username: 'websellpro.si' }] }),
      })

    const accounts = await discoverInstagramAccounts('SUAT_token')

    expect(accounts).toEqual([
      { id: '17841234567890123', username: 'first_account' },
      { id: '17841234567890124', username: 'websellpro.si' },
    ])
    const [secondUrl] = fetchMock.mock.calls[1] as [string]
    expect(secondUrl).toContain('after=cursor-1')
  })

  it('throws on API error', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 400, json: async () => ({ error: { message: 'permission denied' } }) })
    await expect(discoverInstagramAccounts('token')).rejects.toThrow('Account discovery failed')
  })
})

describe('normalizeInstagramUsername', () => {
  it.each([
    ['websellpro.si', 'websellpro.si'],
    ['@websellpro.si', 'websellpro.si'],
    [' WebSellPro.SI ', 'websellpro.si'],
    ['@WebSellPro.Si', 'websellpro.si'],
    ['', ''],
    ['   ', ''],
    ['@', ''],
    [undefined, ''],
    [null, ''],
  ])('normalizes %j to %j', (input, expected) => {
    expect(normalizeInstagramUsername(input as string | undefined)).toBe(expected)
  })
})

describe('selectInstagramAccount (mandatory identity binding)', () => {
  const accounts = [
    { id: 'ig-1', username: 'websellpro.si' },
    { id: 'ig-2', username: 'another_account' },
  ]

  it('accepts the exact expected account among several', () => {
    expect(selectInstagramAccount(accounts, 'websellpro.si')).toEqual({
      ok: true,
      account: accounts[0],
    })
  })

  it.each([
    ['case difference', 'WEBSELLPRO.SI'],
    ['leading @', '@websellpro.si'],
    ['whitespace', '  websellpro.si  '],
    ['@ + case + whitespace', ' @WebSellPro.SI '],
  ])('accepts %s', (_label, expected) => {
    expect(selectInstagramAccount(accounts, expected)).toEqual({ ok: true, account: accounts[0] })
  })

  it.each([
    ['missing (undefined)', undefined],
    ['empty', ''],
    ['blank', '   '],
    ['only @', '@'],
  ])('rejects when expected username is %s (fail closed)', (_label, expected) => {
    expect(selectInstagramAccount(accounts, expected as string | undefined)).toEqual({
      ok: false,
      reason: 'unconfigured',
    })
  })

  it('rejects a wrong account instead of falling back to the first', () => {
    expect(selectInstagramAccount(accounts, 'someone.else')).toEqual({
      ok: false,
      reason: 'mismatch',
    })
  })

  it.each([
    ['a prefix', 'websellpro'],
    ['a suffix extension', 'websellpro.si2'],
    ['a superstring', 'xwebsellpro.si'],
  ])('rejects partial match %s', (_label, expected) => {
    expect(selectInstagramAccount(accounts, expected)).toEqual({ ok: false, reason: 'mismatch' })
  })

  it('rejects when Meta returns no usable username', () => {
    expect(selectInstagramAccount([{ id: 'ig-9', username: '' }], 'websellpro.si')).toEqual({
      ok: false,
      reason: 'none',
    })
    expect(
      selectInstagramAccount([{ id: 'ig-9', username: undefined as unknown as string }], 'websellpro.si'),
    ).toEqual({ ok: false, reason: 'none' })
  })

  it('rejects an empty account list', () => {
    expect(selectInstagramAccount([], 'websellpro.si')).toEqual({ ok: false, reason: 'none' })
  })

  it('skips unusable rows but still finds the expected account', () => {
    const mixed = [
      { id: '', username: 'websellpro.si' },
      { id: 'ig-1', username: 'websellpro.si' },
    ]
    expect(selectInstagramAccount(mixed, 'websellpro.si')).toEqual({
      ok: true,
      account: mixed[1],
    })
  })
})

describe('parseExpiresIn', () => {
  it.each([
    [undefined, null],
    [null, null],
    [3600, 3600],
    ['5184000', 5184000],
  ])('parses %s as %s', (input, expected) => {
    expect(parseExpiresIn(input)).toBe(expected)
  })

  it.each([0, -1, 1.5, 'abc', Number.NaN, Number.POSITIVE_INFINITY])(
    'rejects the malformed value %s',
    (input) => {
      expect(() => parseExpiresIn(input)).toThrow('Malformed expires_in')
    },
  )
})

describe('computeTokenExpiry', () => {
  const now = new Date('2026-12-11T10:00:00.000Z')

  it('adds the reported lifetime to the given clock', () => {
    expect(computeTokenExpiry(3600, now)).toEqual(new Date('2026-12-11T11:00:00.000Z'))
  })

  it('returns null when Meta reported no lifetime', () => {
    expect(computeTokenExpiry(null, now)).toBeNull()
  })

  it('returns null for a non-positive lifetime', () => {
    expect(computeTokenExpiry(0, now)).toBeNull()
  })
})

describe('validateRedirectUri', () => {
  const origin = 'https://preview.example.com'
  const callback = `${origin}/api/auth/instagram/callback`

  it('accepts this app callback on the request origin', () => {
    expect(validateRedirectUri(callback, origin)).toBe(callback)
  })

  it('accepts a plain-http localhost callback for local development', () => {
    const local = 'http://localhost:3000/api/auth/instagram/callback'
    expect(validateRedirectUri(local, 'http://localhost:3000')).toBe(local)
  })

  it.each([
    ['a non-HTTPS remote origin', 'http://preview.example.com/api/auth/instagram/callback'],
    ['another origin', 'https://evil.example.com/api/auth/instagram/callback'],
    ['another path', `${origin}/api/other`],
    ['a query string', `${callback}?next=https://evil.example.com`],
    ['a fragment', `${callback}#fragment`],
    ['an unparseable value', 'not a uri'],
  ])('rejects %s', (_label, value) => {
    expect(validateRedirectUri(value, origin)).toBeNull()
  })

  it('pins the configured URI exactly when one is set', () => {
    const pinned = 'https://www.websellpro.si/api/auth/instagram/callback'
    expect(validateRedirectUri(pinned, origin, pinned)).toBe(pinned)
    expect(validateRedirectUri(callback, origin, pinned)).toBeNull()
    expect(validateRedirectUri(pinned, origin, 'not a uri')).toBeNull()
  })
})