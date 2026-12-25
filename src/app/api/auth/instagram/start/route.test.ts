import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ query: vi.fn() }))
vi.mock('@neondatabase/serverless', () => ({ neon: () => ({ query: mocks.query }) }))

import { GET } from './route'
import { hashState } from '@/lib/instagram/oauth-state'
import { createRateLimitTestStore, type RateLimitTestStore } from '@/lib/meta/rate-limit.test-support'

const ORIGIN = 'https://preview.example.com'
const CALLBACK = `${ORIGIN}/api/auth/instagram/callback`

const ENV_KEYS = ['META_APP_ID', 'INSTAGRAM_CONFIG_ID', 'DATABASE_URL', 'META_ENCRYPTION_KEY', 'INSTAGRAM_REDIRECT_URI', 'INSTAGRAM_EXPECTED_USERNAME']
const originalEnv = new Map(ENV_KEYS.map((key) => [key, process.env[key]]))
let rateStore: RateLimitTestStore

const stateCalls = () =>
  mocks.query.mock.calls.filter(([text]) => String(text).includes('instagram_oauth_states'))

function setEnv(overrides: Record<string, string | undefined> = {}) {
  const values: Record<string, string> = {
    META_APP_ID: 'synthetic-app-id',
    INSTAGRAM_CONFIG_ID: 'synthetic-config-id',
    DATABASE_URL: 'postgresql://synthetic:synthetic@example.invalid/db',
    META_ENCRYPTION_KEY: 'e'.repeat(64),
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

function start(redirectUri: string | null = CALLBACK) {
  const suffix = redirectUri === null ? '' : `?redirect_uri=${encodeURIComponent(redirectUri)}`
  return GET(new Request(`${ORIGIN}/api/auth/instagram/start${suffix}`))
}

function startAt(origin: string, redirectUri: string) {
  const suffix = `?redirect_uri=${encodeURIComponent(redirectUri)}`
  return GET(new Request(`${origin}/api/auth/instagram/start${suffix}`))
}

beforeEach(() => {
  setEnv()
  rateStore = createRateLimitTestStore()
  mocks.query.mockReset()
  mocks.query.mockImplementation(async (text: string, params: unknown[] = []) => {
    if (String(text).includes('rate_limit_buckets')) return rateStore.query(text, params)
    return []
  })
})

afterEach(() => {
  restoreEnv()
})

describe('GET /api/auth/instagram/start', () => {
  it('requires redirect_uri', async () => {
    expect((await start(null)).status).toBe(400)
  })

  it('fails closed with 503 when INSTAGRAM_EXPECTED_USERNAME is not configured', async () => {
    delete process.env.INSTAGRAM_EXPECTED_USERNAME
    expect((await start()).status).toBe(503)
    expect(stateCalls()).toHaveLength(0)
  })

  it('rate-limits repeated starts from one IP', async () => {
    for (let i = 0; i < 10; i += 1) await start()
    expect((await start()).status).toBe(429)
  })

  it.each([
    ['a non-HTTPS origin', 'http://preview.example.com/api/auth/instagram/callback'],
    ['another origin', 'https://evil.example.com/api/auth/instagram/callback'],
    ['another path', `${ORIGIN}/api/other`],
    ['a query string', `${CALLBACK}?next=https://evil.example.com`],
    ['a fragment', `${CALLBACK}#fragment`],
    ['an unparseable value', 'not a uri'],
  ])('rejects %s', async (_label, redirectUri) => {
    expect((await start(redirectUri)).status).toBe(400)
    expect(stateCalls()).toHaveLength(0)
  })

  it('redirects to Facebook Login for Business dialog and sets an HttpOnly state cookie', async () => {
    const response = await start()

    expect(response.status).toBe(307)
    const location = response.headers.get('location')
    expect(location).toContain('https://www.facebook.com/dialog/oauth')
    const u = new URL(location as string)
    expect(u.searchParams.get('client_id')).toBe('synthetic-app-id')
    expect(u.searchParams.get('config_id')).toBe('synthetic-config-id')
    expect(u.searchParams.get('redirect_uri')).toBe(CALLBACK)
    expect(u.searchParams.get('response_type')).toBe('code')
    expect(u.searchParams.get('prompt')).toBe('login')
    expect(u.searchParams.has('scope')).toBe(false) // Unified Login does not use scope parameter
    const state = u.searchParams.get('state')
    expect(state).toMatch(/^[0-9a-f]{64}$/)

    const cookie = response.headers.get('set-cookie') ?? ''
    expect(cookie).toContain(`ws_ig_oauth_state=${hashState(state as string)}`)
    expect(cookie.toLowerCase()).toContain('httponly')
    expect(cookie.toLowerCase()).toContain('samesite=lax')
    expect(cookie).toContain('Path=/api/auth/instagram')
    expect(cookie).toContain('Max-Age=600')
    expect(cookie.toLowerCase()).toContain('secure')

    // INSERT the state + DELETE expired states (opportunistic cleanup).
    const queries = stateCalls()
    expect(queries).toHaveLength(2)
    const [text, params] = queries[0] as [string, unknown[]]
    expect(text).toContain('INSERT INTO instagram_oauth_states')
    expect(params[0]).toBe(hashState(state as string))
    expect(params[1]).toBe(CALLBACK) // redirect_uri (no code_verifier)
  })

  it('accepts only the pinned INSTAGRAM_REDIRECT_URI when configured', async () => {
    const pinned = 'https://www.websellpro.si/api/auth/instagram/callback'
    setEnv({ INSTAGRAM_REDIRECT_URI: pinned })

    expect((await start(pinned)).status).toBe(307)
    expect((await start(CALLBACK)).status).toBe(400)
  })

  it('sets Secure on plain-HTTP non-local requests even with a pinned redirect URI', async () => {
    const pinned = 'https://www.websellpro.si/api/auth/instagram/callback'
    setEnv({ INSTAGRAM_REDIRECT_URI: pinned })

    const response = await startAt('http://preview.example.com', pinned)
    expect(response.status).toBe(307)
    expect((response.headers.get('set-cookie') ?? '').toLowerCase()).toContain('secure')
  })

  it('omits Secure on localhost HTTP for local development', async () => {
    const local = 'http://localhost:3000/api/auth/instagram/callback'
    const response = await startAt('http://localhost:3000', local)
    expect(response.status).toBe(307)
    expect((response.headers.get('set-cookie') ?? '').toLowerCase()).not.toContain('secure')
  })

  it.each(['META_APP_ID', 'INSTAGRAM_CONFIG_ID', 'DATABASE_URL', 'META_ENCRYPTION_KEY'])(
    'answers 503 when %s is missing',
    async (key) => {
      setEnv({ [key]: undefined })
      expect((await start()).status).toBe(503)
    },
  )

  it('answers 503 when the state cannot be stored', async () => {
    mocks.query.mockImplementation(async (text: string, params: unknown[] = []) => {
      if (String(text).includes('rate_limit_buckets')) return rateStore.query(text, params)
      throw new Error('db down')
    })
    expect((await start()).status).toBe(503)
  })

  it('answers 503 when the shared rate-limit store fails', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    mocks.query.mockRejectedValue(new Error('shared store down'))
    expect((await start()).status).toBe(503)
    spy.mockRestore()
  })
})