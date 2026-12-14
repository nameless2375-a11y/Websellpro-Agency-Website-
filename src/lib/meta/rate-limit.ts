/**
 * Fixed-window rate limiting for sensitive Meta/founder surfaces.
 *
 * This mirrors the project's existing pattern (/api/contact): an in-memory
 * per-instance counter. IMPORTANT LIMITATION: on serverless/Vercel each
 * instance counts independently, so limits are defense-in-depth per
 * instance, NOT a distributed guarantee. A durable limiter would need a
 * shared store (e.g. a Neon counter table applied by migration) — deferred
 * deliberately; do not treat these numbers as global caps.
 *
 * Identity: callers pass a bucket key. For IP-based buckets use
 * clientIpKey() (Vercel's x-real-ip first, then the first x-forwarded-for
 * hop, mirroring /api/contact). Never trust arbitrary client headers
 * beyond the platform-set ones.
 */

interface Bucket {
  count: number
  resetAt: number
}

const buckets = new Map<string, Bucket>()

export interface RateLimitResult {
  limited: boolean
  /** ms until the window resets (0 when not limited). */
  retryAfterMs: number
}

/**
 * Records one attempt for `key` in a fixed window and reports whether it
 * exceeds `limit`. `now` is injectable for tests. Expired buckets are
 * pruned lazily; the map is also cleared when it grows past a sane bound
 * so a flood of distinct keys cannot grow memory without limit
 * (clearing resets counters — acceptable for this per-instance layer).
 */
export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now: number = Date.now(),
): RateLimitResult {
  if (!key || limit <= 0 || windowMs <= 0) return { limited: false, retryAfterMs: 0 }

  let bucket = buckets.get(key)
  if (!bucket || now >= bucket.resetAt) {
    bucket = { count: 0, resetAt: now + windowMs }
    buckets.set(key, bucket)
    if (buckets.size > 10_000) {
      for (const [k, b] of buckets) {
        if (now >= b.resetAt) buckets.delete(k)
      }
      if (buckets.size > 10_000) buckets.clear()
    }
  }
  bucket.count += 1
  if (bucket.count > limit) {
    return { limited: true, retryAfterMs: Math.max(0, bucket.resetAt - now) }
  }
  return { limited: false, retryAfterMs: 0 }
}

/** Test-only: drop all counters (module state is per-test-file anyway). */
export function resetRateLimitsForTests(): void {
  buckets.clear()
}

/**
 * Best available client IP for bucketing. Prefers x-real-ip (set by the
 * platform/proxy), then the first x-forwarded-for hop. Falls back to a
 * shared 'unknown' bucket so header-less callers are still limited
 * together rather than bypassing the limiter.
 */
export function clientIpKey(headers: Headers): string {
  const realIp = headers.get('x-real-ip')?.trim()
  if (realIp) return realIp
  const forwarded = headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  if (forwarded) return forwarded
  return 'unknown'
}
