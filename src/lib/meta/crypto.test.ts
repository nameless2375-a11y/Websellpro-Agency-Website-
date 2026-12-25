import { describe, expect, it } from 'vitest'
import { encrypt, decrypt, constantTimeEqual } from './crypto'

const KEY = '0'.repeat(64) // 32 zero bytes, valid hex

describe('encrypt/decrypt', () => {
  it('round-trips a plaintext', () => {
    const plaintext = 'synthetic-access-token-value'
    const ciphertext = encrypt(plaintext, KEY)
    expect(ciphertext).not.toBe(plaintext)
    expect(decrypt(ciphertext, KEY)).toBe(plaintext)
  })

  it('produces different ciphertext for the same plaintext (random IV)', () => {
    const a = encrypt('same-plaintext', KEY)
    const b = encrypt('same-plaintext', KEY)
    expect(a).not.toBe(b)
    expect(decrypt(a, KEY)).toBe('same-plaintext')
    expect(decrypt(b, KEY)).toBe('same-plaintext')
  })

  it('rejects a wrong key', () => {
    const ciphertext = encrypt('plaintext', KEY)
    expect(() => decrypt(ciphertext, 'f'.repeat(64))).toThrow()
  })

  it('rejects a short key', () => {
    expect(() => encrypt('plaintext', 'short')).toThrow()
  })
})

describe('constantTimeEqual', () => {
  it('accepts equal values', () => {
    expect(constantTimeEqual('same', 'same')).toBe(true)
  })

  it('rejects different values', () => {
    expect(constantTimeEqual('same', 'differ')).toBe(false)
  })

  it('rejects different lengths', () => {
    expect(constantTimeEqual('short', 'a-much-longer-value')).toBe(false)
  })
})
