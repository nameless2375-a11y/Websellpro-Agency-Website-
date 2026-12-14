/**
 * Encrypted at-rest storage for OAuth access tokens and credentials.
 *
 * AES-256-GCM with a 32-byte key derived from META_ENCRYPTION_KEY.
 * Each value is prefixed with a random 12-byte IV; the IV is stored
 * alongside the ciphertext so decryption is self-contained.
 *
 * Server-only: reads META_ENCRYPTION_KEY from the environment. Without it,
 * encrypt throws and decrypt throws — tokens cannot be stored or read.
 */
import { createCipheriv, createDecipheriv, randomBytes, timingSafeEqual } from 'node:crypto'

const ALGORITHM = 'aes-256-gcm'
const IV_BYTES = 12
const TAG_BYTES = 16

function keyBytes(key: string): Buffer {
  const hex = key.replace(/\s/g, '')
  if (hex.length !== 64 || !/^[0-9a-f]{64}$/i.test(hex)) {
    throw new Error('META_ENCRYPTION_KEY must be 64 hex characters (32 bytes)')
  }
  return Buffer.from(hex, 'hex')
}

export function encrypt(plaintext: string, key: string): string {
  const iv = randomBytes(IV_BYTES)
  const cipher = createCipheriv(ALGORITHM, keyBytes(key), iv)
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return Buffer.concat([iv, tag, ciphertext]).toString('base64')
}

export function decrypt(ciphertextBase64: string, key: string): string {
  const data = Buffer.from(ciphertextBase64, 'base64')
  if (data.length < IV_BYTES + TAG_BYTES) throw new Error('ciphertext too short')
  const iv = data.subarray(0, IV_BYTES)
  const tag = data.subarray(IV_BYTES, IV_BYTES + TAG_BYTES)
  const body = data.subarray(IV_BYTES + TAG_BYTES)
  const decipher = createDecipheriv(ALGORITHM, keyBytes(key), iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(body), decipher.final()]).toString('utf8')
}

/** Constant-time equality for comparing decrypted values without leaking timing. */
export function constantTimeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a, 'utf8')
  const right = Buffer.from(b, 'utf8')
  if (left.length !== right.length) return false
  return timingSafeEqual(left, right)
}
