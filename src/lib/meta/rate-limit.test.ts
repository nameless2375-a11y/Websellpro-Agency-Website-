import { beforeEach, describe, expect, it, vi } from 'vitest'
import { checkRateLimit, clientIpKey, resolveRateLimitQuery } from './rate-limit'
import { createRateLimitTestStore } from './rate-limit.test-support'

describe('checkRateLimit (shared store)', () => {
  const store = createRateLimitTestStore()

  beforeEach(() => {
    store.reset()
  })

  it('allows requests within the limit and limits beyond it through the shared store', async () => {
    const now = 1_000_000
    for (let i = 0; i < 3; i += 1) {
      const result = await checkRateLimit('k', 3, 60_000, { now, query: store.query })
      expect(result).toEqual({ limited: false, retryAfterMs: 0, unavailable: false })
    }
    const over = await checkRateLimit('k', 3, 60_000, { now, query: store.query })
    expect(over).toMatchObject({ limited: true, unavailable: false })
    expect(over.retryAfterMs).toBeGreaterThan(0)
  })

  it('resets the shared bucket after the window passes', async () => {
    const t0 = 1_000_000
    expect((await checkRateLimit('k', 1, 60_000, { now: t0, query: store.query })).limited).toBe(false)
    expect((await checkRateLimit('k', 1, 60_000, { now: t0 + 1_000, query: store.query })).limited).toBe(true)
    expect((await checkRateLimit('k', 1, 60_000, { now: t0 + 60_001, query: store.query })).limited).toBe(false)
  })

  it('keeps shared buckets independent per key', async () => {
    expect((await checkRateLimit('a', 1, 60_000, { now: 0, query: store.query })).limited).toBe(false)
    expect((await checkRateLimit('a', 1, 60_000, { now: 0, query: store.query })).limited).toBe(true)
    expect((await checkRateLimit('b', 1, 60_000, { now: 0, query: store.query })).limited).toBe(false)
  })

  it('never limits when key/limit/window are unusable', async () => {
    expect(await checkRateLimit('', 1, 60_000, { query: null })).toEqual({
      limited: false,
      retryAfterMs: 0,
      unavailable: false,
    })
    expect(await checkRateLimit('k', 0, 60_000, { query: null })).toEqual({
      limited: false,
      retryAfterMs: 0,
      unavailable: false,
    })
    expect(await checkRateLimit('k', 1, 0, { query: null })).toEqual({
      limited: false,
      retryAfterMs: 0,
      unavailable: false,
    })
  })

  it('fails closed when the shared store is not configured', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const result = await checkRateLimit('sensitive-bucket-key', 3, 60_000, { query: null })
    expect(result).toEqual({ limited: true, retryAfterMs: 0, unavailable: true })
    const output = spy.mock.calls.map((call) => call.join(' ')).join('\n')
    expect(output).toContain('[rate-limit]')
    expect(output).not.toContain('sensitive-bucket-key')
    spy.mockRestore()
  })

  it('fails closed when the shared store query fails and logs no key or secret', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const result = await checkRateLimit('sensitive-bucket-key', 3, 60_000, {
      query: async () => {
        throw new Error('postgresql://synthetic:synthetic@example.invalid/db')
      },
    })
    expect(result).toEqual({ limited: true, retryAfterMs: 0, unavailable: true })
    const output = spy.mock.calls.map((call) => call.join(' ')).join('\n')
    expect(output).toContain('[rate-limit]')
    expect(output).not.toContain('sensitive-bucket-key')
    expect(output).not.toContain('example.invalid')
    expect(output).not.toContain('postgresql://')
    spy.mockRestore()
  })

  it('fails closed when the shared store returns a malformed response', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await checkRateLimit('k', 3, 60_000, { query: async () => [] })).toEqual({
      limited: true,
      retryAfterMs: 0,
      unavailable: true,
    })
    expect(
      await checkRateLimit('k', 3, 60_000, {
        query: async () => [{ count: 'not-a-number', window_end_ms: null }],
      }),
    ).toEqual({ limited: true, retryAfterMs: 0, unavailable: true })
    spy.mockRestore()
  })
})

describe('resolveRateLimitQuery', () => {
  it('returns null without a database or in Production by default', () => {
    expect(resolveRateLimitQuery({})).toBeNull()
    expect(
      resolveRateLimitQuery({
        VERCEL_ENV: 'production',
        DATABASE_RUNTIME_URL: 'postgresql://synthetic:synthetic@example.invalid/db',
      }),
    ).toBeNull()
  })

  it('uses the runtime URL in Preview', () => {
    expect(
      typeof resolveRateLimitQuery({
        VERCEL_ENV: 'preview',
        DATABASE_RUNTIME_URL: 'postgresql://synthetic:synthetic@example.invalid/db',
      }),
    ).toBe('function')
  })
})

describe('clientIpKey', () => {
  it('prefers x-real-ip, then the first x-forwarded-for hop', () => {
    expect(
      clientIpKey(new Headers({ 'x-real-ip': '203.0.113.9', 'x-forwarded-for': '198.51.100.1, 10.0.0.1' })),
    ).toBe('203.0.113.9')
    expect(clientIpKey(new Headers({ 'x-forwarded-for': '198.51.100.1, 10.0.0.1' }))).toBe(
      '198.51.100.1',
    )
  })

  it('falls back to a shared unknown bucket', () => {
    expect(clientIpKey(new Headers())).toBe('unknown')
  })
})
