import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ query: vi.fn() }))
vi.mock('@neondatabase/serverless', () => ({ neon: () => ({ query: mocks.query }) }))

import { GET } from './route'

const READ_KEY = 'synthetic-read-key'
const ENV_KEYS = ['META_EVENTS_API_KEY', 'DATABASE_URL']
const originalEnv = new Map(ENV_KEYS.map((key) => [key, process.env[key]]))

function setEnv(overrides: Record<string, string | undefined> = {}) {
  const values: Record<string, string> = {
    META_EVENTS_API_KEY: READ_KEY,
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

function request(key: string | null = READ_KEY) {
  const headers: Record<string, string> = {}
  if (key !== null) headers.authorization = `Bearer ${key}`
  return new Request('http://localhost/api/meta/health', { headers })
}

beforeEach(() => {
  setEnv()
  mocks.query.mockReset()
  mocks.query.mockImplementation(async (text: string) => {
    if (String(text).includes('instagram_tokens')) return [{ accounts: 0, expires_at: null }]
    return [{ total: 0, last_24h: 0, last_received: null }]
  })
})

afterEach(() => {
  restoreEnv()
})

describe('GET /api/meta/health', () => {
  it('rejects a request without the read credential', async () => {
    expect((await GET(request(null))).status).toBe(401)
  })

  it('rejects a wrong credential', async () => {
    expect((await GET(request('wrong-key'))).status).toBe(401)
  })

  it('fails closed when the read key is not configured', async () => {
    setEnv({ META_EVENTS_API_KEY: undefined })
    expect((await GET(request())).status).toBe(503)
  })

  it('answers 200 with the report when the database responds', async () => {
    const response = await GET(request())
    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.database).toEqual({ configured: true, reachable: true })
    expect(body.whatsapp.events.total).toBe(0)
    expect(JSON.stringify(body)).not.toContain(READ_KEY)
  })

  it('answers 503 when the database fails', async () => {
    mocks.query.mockRejectedValue(new Error('db down'))
    expect((await GET(request())).status).toBe(503)
  })

  it('answers 503 when no database is configured', async () => {
    setEnv({ DATABASE_URL: undefined })
    expect((await GET(request())).status).toBe(503)
  })
})
