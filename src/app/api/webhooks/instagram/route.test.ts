import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const queryMock = vi.fn()
vi.mock('@neondatabase/serverless', () => ({ neon: () => ({ query: queryMock }) }))

import { GET, POST } from './route'

const ENV_KEYS = ['INSTAGRAM_VERIFY_TOKEN', 'INSTAGRAM_APP_SECRET', 'DATABASE_URL']
const originalEnv = new Map(ENV_KEYS.map((key) => [key, process.env[key]]))
const VERIFY = 'synthetic-verify-token'

function setEnv(overrides: Record<string, string | undefined> = {}) {
  const values: Record<string, string> = {
    INSTAGRAM_VERIFY_TOKEN: VERIFY,
    INSTAGRAM_APP_SECRET: 'synthetic-app-secret',
    DATABASE_URL: 'postgresql://synthetic:synthetic@example.invalid/db',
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

function handshake(params: Record<string, string | undefined>) {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) if (value !== undefined) search.set(key, value)
  return GET(new Request(`http://localhost/api/webhooks/instagram?${search.toString()}`))
}

const valid = {
  'hub.mode': 'subscribe',
  'hub.verify_token': VERIFY,
  'hub.challenge': 'challenge-value',
}

beforeEach(() => {
  setEnv()
  queryMock.mockReset()
})

afterEach(() => {
  restoreEnv()
})

describe('GET /api/webhooks/instagram verification handshake', () => {
  it('echoes the challenge for the correct token', async () => {
    const response = await handshake(valid)
    expect(response.status).toBe(200)
    expect(await response.text()).toBe('challenge-value')
  })

  it('rejects a wrong token of the same length', async () => {
    const response = await handshake({ ...valid, 'hub.verify_token': 'x'.repeat(VERIFY.length) })
    expect(response.status).toBe(403)
  })

  it('rejects a wrong token of a different length without throwing', async () => {
    const response = await handshake({ ...valid, 'hub.verify_token': 'short' })
    expect(response.status).toBe(403)
  })

  it('rejects a very long token', async () => {
    const response = await handshake({ ...valid, 'hub.verify_token': 'x'.repeat(10_000) })
    expect(response.status).toBe(403)
  })

  it('rejects a missing token', async () => {
    const response = await handshake({ ...valid, 'hub.verify_token': undefined })
    expect(response.status).toBe(403)
  })

  it('rejects an empty token', async () => {
    const response = await handshake({ ...valid, 'hub.verify_token': '' })
    expect(response.status).toBe(403)
  })

  it('rejects when the verify token is not configured', async () => {
    setEnv({ INSTAGRAM_VERIFY_TOKEN: undefined })
    const response = await handshake(valid)
    expect(response.status).toBe(403)
  })

  it('rejects a wrong mode', async () => {
    const response = await handshake({ ...valid, 'hub.mode': 'unsubscribe' })
    expect(response.status).toBe(403)
  })

  it('rejects a missing challenge', async () => {
    const response = await handshake({ ...valid, 'hub.challenge': undefined })
    expect(response.status).toBe(403)
  })

  it('answers a malformed request with 403, not an exception', async () => {
    const response = await GET(new Request('http://localhost/api/webhooks/instagram'))
    expect(response.status).toBe(403)
  })
})

describe('POST /api/webhooks/instagram signature', () => {
  it('rejects an unsigned delivery', async () => {
    const response = await POST(
      new Request('http://localhost/api/webhooks/instagram', {
        method: 'POST',
        body: JSON.stringify({ object: 'instagram', entry: [] }),
      }),
    )
    expect(response.status).toBe(403)
  })

  it('fails closed when the app secret is not configured', async () => {
    setEnv({ INSTAGRAM_APP_SECRET: undefined })
    const response = await POST(
      new Request('http://localhost/api/webhooks/instagram', {
        method: 'POST',
        body: JSON.stringify({ object: 'instagram', entry: [] }),
      }),
    )
    expect(response.status).toBe(503)
  })
})
