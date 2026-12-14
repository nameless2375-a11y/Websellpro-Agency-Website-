import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { middleware } from './middleware'
import { resetRateLimitsForTests } from '@/lib/meta/rate-limit'

const USER = 'founder'
const PASS = 'secret-pass'
const BASIC = `Basic ${Buffer.from(`${USER}:${PASS}`).toString('base64')}`
const ENV_KEYS = ['FOUNDER_ADMIN_USER', 'FOUNDER_ADMIN_PASSWORD']
const originalEnv = new Map(ENV_KEYS.map((key) => [key, process.env[key]]))

beforeEach(() => {
  process.env.FOUNDER_ADMIN_USER = USER
  process.env.FOUNDER_ADMIN_PASSWORD = PASS
  resetRateLimitsForTests()
})
afterEach(() => {
  for (const key of ENV_KEYS) {
    const value = originalEnv.get(key)
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
})

function call(path: string, init: { method?: string; headers?: Record<string, string> } = {}) {
  const headers: Record<string, string> = { ...(init.headers ?? {}) }
  return middleware(
    new NextRequest(`http://localhost:3000${path}`, {
      method: init.method ?? 'GET',
      headers,
    }),
  )
}

const authedMutation = (extra: Record<string, string> = {}) =>
  call('/api/admin/instagram/sync', {
    method: 'POST',
    headers: { authorization: BASIC, origin: 'http://localhost:3000', ...extra },
  })

describe('founder middleware gate', () => {
  it('returns 401 without credentials', () => {
    expect(call('/api/admin/instagram/sync', { method: 'POST' }).status).toBe(401)
  })

  it('returns 503 when founder credentials are unconfigured (fail closed)', () => {
    delete process.env.FOUNDER_ADMIN_USER
    expect(call('/instagram').status).toBe(503)
  })

  it('allows authenticated read-only GET without Origin', () => {
    expect(call('/api/admin/instagram/rules', { headers: { authorization: BASIC } }).status).toBe(200)
  })

  it('allows a same-origin authenticated mutation', () => {
    expect(authedMutation().status).toBe(200)
  })

  it('rejects a foreign-origin mutation with 403', () => {
    expect(authedMutation({ origin: 'https://evil.example.com' }).status).toBe(403)
  })

  it('rejects a mutation with no Origin with 403', () => {
    const response = call('/api/admin/instagram/sync', {
      method: 'POST',
      headers: { authorization: BASIC },
    })
    expect(response.status).toBe(403)
  })

  it('rejects a malformed Origin with 403', () => {
    expect(authedMutation({ origin: 'null' }).status).toBe(403)
  })

  it('rejects a mutation whose Origin host does not match the Host', () => {
    // Origin host localhost:3000 vs request host localhost:3000 normally;
    // a spoofed Origin naming another host must not pass.
    expect(authedMutation({ origin: 'http://www.websellpro.si' }).status).toBe(403)
  })

  it('rejects a non-JSON content type on a bodied mutation', () => {
    const response = authedMutation({
      'content-type': 'text/plain',
      'content-length': '5',
    })
    expect(response.status).toBe(403)
  })

  it('rate-limits burst authentication attempts per IP', () => {
    let lastStatus = 0
    for (let i = 0; i < 65; i += 1) {
      lastStatus = call('/api/admin/instagram/rules').status
    }
    expect(lastStatus).toBe(429)
  })
})
