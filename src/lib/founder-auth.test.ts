import { describe, expect, it } from 'vitest'
import {
  checkFounderAuth,
  founderCredentials,
  parseBasicAuth,
  timingSafeStringEqual,
} from './founder-auth'

const ENV = { FOUNDER_ADMIN_USER: 'founder', FOUNDER_ADMIN_PASSWORD: 'secret-pass' }
const basic = (value: string) => `Basic ${Buffer.from(value, 'utf8').toString('base64')}`

describe('parseBasicAuth', () => {
  it('decodes user and password', () => {
    expect(parseBasicAuth(basic('founder:secret-pass'))).toEqual({
      user: 'founder',
      password: 'secret-pass',
    })
  })

  it('keeps colons inside the password', () => {
    expect(parseBasicAuth(basic('founder:a:b:c'))).toEqual({ user: 'founder', password: 'a:b:c' })
  })

  it('rejects malformed headers', () => {
    expect(parseBasicAuth(null)).toBeNull()
    expect(parseBasicAuth('Bearer token')).toBeNull()
    expect(parseBasicAuth('Basic !!!')).toBeNull()
    expect(parseBasicAuth(basic('nocolon'))).toBeNull()
  })
})

describe('timingSafeStringEqual', () => {
  it('compares without an early return', () => {
    expect(timingSafeStringEqual('abc', 'abc')).toBe(true)
    expect(timingSafeStringEqual('abc', 'abd')).toBe(false)
    expect(timingSafeStringEqual('abc', 'abcd')).toBe(false)
    expect(timingSafeStringEqual('', '')).toBe(true)
  })
})

describe('checkFounderAuth', () => {
  it('accepts the configured credentials', () => {
    expect(checkFounderAuth(basic('founder:secret-pass'), ENV)).toBe('ok')
  })

  it('rejects a wrong user or password', () => {
    expect(checkFounderAuth(basic('someone:secret-pass'), ENV)).toBe('unauthorized')
    expect(checkFounderAuth(basic('founder:wrong'), ENV)).toBe('unauthorized')
    expect(checkFounderAuth(null, ENV)).toBe('unauthorized')
  })

  it('fails closed when credentials are not configured', () => {
    expect(checkFounderAuth(basic('founder:secret-pass'), {})).toBe('unconfigured')
    expect(founderCredentials({ FOUNDER_ADMIN_USER: 'founder' })).toBeNull()
  })
})
