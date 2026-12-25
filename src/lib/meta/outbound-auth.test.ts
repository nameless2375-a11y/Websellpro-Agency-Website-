import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { authorizeOutbound, constantTimeEqual } from './outbound-auth'

const ENV_KEY = 'META_OUTBOUND_API_KEY'
const original = process.env[ENV_KEY]

function request(authorization?: string) {
  return new Request('http://localhost:3000/api/test', {
    method: 'POST',
    headers: authorization ? { authorization } : {},
  })
}

describe('authorizeOutbound', () => {
  beforeEach(() => {
    process.env[ENV_KEY] = 'synthetic-outbound-key'
  })

  afterEach(() => {
    if (original === undefined) delete process.env[ENV_KEY]
    else process.env[ENV_KEY] = original
  })

  it('accepts the configured bearer key', () => {
    expect(authorizeOutbound(request('Bearer synthetic-outbound-key'))).toEqual({ ok: true })
  })

  it('rejects a missing Authorization header', () => {
    expect(authorizeOutbound(request())).toMatchObject({ ok: false, status: 401 })
  })

  it('rejects a wrong key', () => {
    expect(authorizeOutbound(request('Bearer wrong-key'))).toMatchObject({ ok: false, status: 401 })
  })

  it('rejects a non-bearer scheme', () => {
    expect(authorizeOutbound(request('Basic c3ludGg6c2VjcmV0'))).toMatchObject({
      ok: false,
      status: 401,
    })
  })

  it('rejects an empty bearer value', () => {
    expect(authorizeOutbound(request('Bearer   '))).toMatchObject({ ok: false, status: 401 })
  })

  it('fails closed when the key is not configured', () => {
    delete process.env[ENV_KEY]
    expect(authorizeOutbound(request('Bearer anything'))).toMatchObject({ ok: false, status: 503 })
  })
})

describe('constantTimeEqual', () => {
  it.each([
    ['equal strings', 'abc', 'abc', true],
    ['different strings', 'abc', 'abd', false],
    ['different lengths', 'abc', 'abcdef', false],
    ['empty vs empty', '', '', true],
    ['empty vs value', '', 'a', false],
  ])('%s', (_label, a, b, expected) => {
    expect(constantTimeEqual(a, b)).toBe(expected)
  })
})
