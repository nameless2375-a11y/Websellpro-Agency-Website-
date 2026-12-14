import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { constantTimeEqual, verifyHmacSha256 } from './signature'

const SECRET = 'synthetic-meta-app-secret'
const body = Buffer.from('{"object":"instagram","entry":[]}')

function sign(text: string, secret = SECRET) {
  return `sha256=${createHmac('sha256', secret).update(text).digest('hex')}`
}

describe('verifyHmacSha256', () => {
  it('accepts a signature computed over the exact raw bytes', () => {
    expect(verifyHmacSha256(body, sign(body.toString('utf8')), SECRET)).toBe(true)
  })

  it('rejects a signature from another secret', () => {
    expect(verifyHmacSha256(body, sign(body.toString('utf8'), 'other'), SECRET)).toBe(false)
  })

  it('rejects a tampered body', () => {
    const tampered = Buffer.from(`${body.toString('utf8')} `)
    expect(verifyHmacSha256(tampered, sign(body.toString('utf8')), SECRET)).toBe(false)
  })

  it.each([
    ['missing', null],
    ['empty', ''],
    ['wrong prefix', `sha1=${'a'.repeat(40)}`],
    ['not hex', `sha256=${'z'.repeat(64)}`],
    ['truncated', `sha256=${'a'.repeat(63)}`],
  ])('rejects a %s header', (_label, header) => {
    expect(verifyHmacSha256(body, header, SECRET)).toBe(false)
  })
})

describe('constantTimeEqual', () => {
  it.each([
    ['equal', 'token-value', 'token-value', true],
    ['different content', 'token-value', 'token-valu3', false],
    ['different length', 'short', 'much-longer-value', false],
    ['empty vs empty', '', '', true],
    ['empty vs value', '', 'x', false],
  ])('%s', (_label, a, b, expected) => {
    expect(constantTimeEqual(a, b)).toBe(expected)
  })
})
