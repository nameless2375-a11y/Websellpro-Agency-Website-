/**
 * Test-only in-memory stand-in for the shared rate-limit SQL upsert.
 * It mirrors the fixed-window semantics of src/lib/meta/rate-limit.ts and is
 * never imported by production code.
 */
export interface RateLimitTestStore {
  query: (text: string, params?: unknown[]) => Promise<Record<string, unknown>[]>
  reset: () => void
}

export function createRateLimitTestStore(): RateLimitTestStore {
  const buckets = new Map<string, { count: number; windowEnd: number }>()

  return {
    reset() {
      buckets.clear()
    },
    async query(text, params = []) {
      if (!String(text).includes('rate_limit_buckets')) return []
      const [key, now, windowMs] = params as [string, number, number]
      let bucket = buckets.get(key)
      if (!bucket || now >= bucket.windowEnd) {
        bucket = { count: 0, windowEnd: now + windowMs }
      }
      bucket.count += 1
      buckets.set(key, bucket)
      return [{ count: bucket.count, window_end_ms: bucket.windowEnd }]
    },
  }
}
