/**
 * Shared Meta webhook signature validation.
 *
 * Used by both WhatsApp Cloud API (X-Hub-Signature-256) and Instagram
 * webhooks (X-Hub-Signature or X-Hub-Signature-256). Pure functions only:
 * constant-time HMAC comparison over the exact raw body bytes.
 */
import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

/** Constant-time equality for two strings of any length (fixed-length digests first). */
export function constantTimeEqual(a: string, b: string): boolean {
  const left = createHash('sha256').update(a).digest()
  const right = createHash('sha256').update(b).digest()
  return timingSafeEqual(left, right)
}

/** Verifies `sha256=<hex>` over raw bytes with the given app secret. */
export function verifyHmacSha256(
  rawBody: Uint8Array,
  header: string | null,
  secret: string,
): boolean {
  if (!header) return false
  const match = /^sha256=([0-9a-f]{64})$/i.exec(header.trim())
  if (!match) return false
  const provided = Buffer.from(match[1], 'hex')
  const expected = createHmac('sha256', secret).update(rawBody).digest()
  return provided.length === expected.length && timingSafeEqual(provided, expected)
}
