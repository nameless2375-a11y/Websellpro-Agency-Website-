/**
 * Shared fixed-window rate limiting for sensitive Meta/founder/contact surfaces.
 *
 * Backed by the Neon `rate_limit_buckets` table (migration 0010), so every
 * serverless instance counts the same bucket. One atomic UPSERT per attempt
 * decides the window; no read-then-write race.
 *
 * Fail-closed: when the shared store is not configured or the query fails, the
 * caller receives `limited: true, unavailable: true` and must answer 503 rather
 * than allow the request through. Failures log a fixed message only — never
 * the bucket key, IP, payload or database URL.
 *
 * Identity: callers pass a bucket key. For IP-based buckets use
 * clientIpKey() (Vercel's x-real-ip first, then the first x-forwarded-for
 * hop). Never trust arbitrary client headers beyond the platform-set ones.
 */
import { neon } from '@neondatabase/serverless'
import { agencyDatabaseUrl } from '@/lib/db/connection'

export interface RateLimitResult {
  limited: boolean
  /** ms until the window resets (0 when not limited or unavailable). */
  retryAfterMs: number
  /** True when the shared store could not be consulted; callers must fail closed. */
  unavailable: boolean
}

export type RateLimitQuery = (text: string, params?: unknown[]) => Promise<Record<string, unknown>[]>

const UPSERT_SQL = `
INSERT INTO rate_limit_buckets (bucket_key, count, window_end)
VALUES ($1, 1, to_timestamp(($2::double precision + $3::double precision) / 1000.0))
ON CONFLICT (bucket_key) DO UPDATE SET
  count = CASE
    WHEN rate_limit_buckets.window_end <= to_timestamp($2::double precision / 1000.0) THEN 1
    ELSE rate_limit_buckets.count + 1
  END,
  window_end = CASE
    WHEN rate_limit_buckets.window_end <= to_timestamp($2::double precision / 1000.0)
      THEN to_timestamp(($2::double precision + $3::double precision) / 1000.0)
    ELSE rate_limit_buckets.window_end
  END
RETURNING count, (extract(epoch from window_end) * 1000.0)::double precision AS window_end_ms
`

/** Resolves a shared limiter query from the runtime/migration DB URL, or null when unconfigured. */
export function resolveRateLimitQuery(
  env: Record<string, string | undefined> = process.env,
): RateLimitQuery | null {
  const databaseUrl = agencyDatabaseUrl(env)
  if (!databaseUrl) return null
  const sql = neon(databaseUrl)
  return (text, params) => sql.query(text, params) as Promise<Record<string, unknown>[]>
}

export interface CheckRateLimitOptions {
  now?: number
  /** Injectable for unit tests; omitted means resolve from the environment. */
  query?: RateLimitQuery | null
}

/**
 * Records one attempt for `key` in a fixed window and reports whether it
 * exceeds `limit`. Shared across instances through Neon. Any store failure is
 * fail-closed (`limited: true, unavailable: true`) so callers answer 503.
 */
export async function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  options: CheckRateLimitOptions = {},
): Promise<RateLimitResult> {
  if (!key || limit <= 0 || windowMs <= 0) {
    return { limited: false, retryAfterMs: 0, unavailable: false }
  }

  const now = options.now ?? Date.now()
  const query = 'query' in options ? options.query : resolveRateLimitQuery()
  if (!query) {
    console.error('[rate-limit] shared store unavailable: not configured')
    return { limited: true, retryAfterMs: 0, unavailable: true }
  }

  try {
    const rows = await query(UPSERT_SQL, [key, now, windowMs])
    const row = rows[0]
    const count = Number(row?.count)
    const windowEndMs = Number(row?.window_end_ms)
    if (!row || !Number.isFinite(count) || !Number.isFinite(windowEndMs)) {
      console.error('[rate-limit] shared store unavailable: malformed response')
      return { limited: true, retryAfterMs: 0, unavailable: true }
    }
    if (count > limit) {
      return {
        limited: true,
        retryAfterMs: Math.max(0, Math.ceil(windowEndMs - now)),
        unavailable: false,
      }
    }
    return { limited: false, retryAfterMs: 0, unavailable: false }
  } catch {
    console.error('[rate-limit] shared store unavailable: query failed')
    return { limited: true, retryAfterMs: 0, unavailable: true }
  }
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
