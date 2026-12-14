import { beforeEach, describe, expect, it } from 'vitest'
import { checkRateLimit, clientIpKey, resetRateLimitsForTests } from './rate-limit'

beforeEach(() => resetRateLimitsForTests())

describe('checkRateLimit', () => {
  it('allows requests within the limit and limits beyond it', () => {
    const now = 1_000_000
    for (let i = 0; i < 3; i += 1) {
      expect(checkRateLimit('k', 3, 60_000, now).limited).toBe(false)
    }
    const over = checkRateLimit('k', 3, 60_000, now)
    expect(over.limited).toBe(true)
    expect(over.retryAfterMs).toBeGreaterThan(0)
  })

  it('resets after the window passes', () => {
    const t0 = 1_000_000
    expect(checkRateLimit('k', 1, 60_000, t0).limited).toBe(false)
    expect(checkRateLimit('k', 1, 60_000, t0 + 1_000).limited).toBe(true)
    expect(checkRateLimit('k', 1, 60_000, t0 + 60_001).limited).toBe(false)
  })

  it('keeps buckets independent per key', () => {
    expect(checkRateLimit('a', 1, 60_000, 0).limited).toBe(false)
    expect(checkRateLimit('a', 1, 60_000, 0).limited).toBe(true)
    expect(checkRateLimit('b', 1, 60_000, 0).limited).toBe(false)
  })

  it('never limits when key/limit/window are unusable', () => {
    expect(checkRateLimit('', 1, 60_000, 0).limited).toBe(false)
    expect(checkRateLimit('k', 0, 60_000, 0).limited).toBe(false)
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
