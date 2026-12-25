/**
 * Query construction for authenticated Meta event retrieval.
 *
 * The two platform tables have different columns: whatsapp_events has
 * waba_id / phone_number_id and no platform column, instagram_events has
 * account_id and a platform column. Each platform therefore has an explicit
 * column list; nothing is interpolated from the request.
 */

const PLATFORMS = {
  whatsapp: {
    table: 'whatsapp_events',
    columns:
      'id, dedupe_key, event_type, field, waba_id, phone_number_id, object_id, status, provider_timestamp, payload, received_at',
  },
  instagram: {
    table: 'instagram_events',
    columns:
      'id, dedupe_key, event_type, field, account_id, object_id, status, provider_timestamp, payload, received_at',
  },
} as const

export type MetaPlatform = keyof typeof PLATFORMS

export const DEFAULT_LIMIT = 50
export const MAX_LIMIT = 500

/** Validates `since`; invalid timestamps are rejected rather than silently ignored. */
export function parseSince(
  value: string | null,
): { ok: true; value: string | null } | { ok: false } {
  if (!value) return { ok: true, value: null }
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return { ok: false }
  return { ok: true, value: date.toISOString() }
}

/** Clamps `limit` to 1..500, defaulting to 50 for missing or non-numeric input. */
export function parseLimit(value: string | null): number {
  const parsed = Number(value ?? DEFAULT_LIMIT)
  if (!Number.isFinite(parsed)) return DEFAULT_LIMIT
  return Math.min(Math.max(Math.trunc(parsed), 1), MAX_LIMIT)
}

/**
 * Deterministic parameterized query for one platform. The table, column list
 * and limit placeholder come from constants, never from the request.
 */
export function buildEventsQuery(
  platform: MetaPlatform,
  since: string | null,
  limit: number,
): { text: string; params: unknown[] } {
  const { table, columns } = PLATFORMS[platform]
  const params: unknown[] = []
  let where = ''
  if (since) {
    params.push(since)
    where = `WHERE received_at > $${params.length} `
  }
  params.push(limit)
  const text = `SELECT ${columns} FROM ${table} ${where}ORDER BY received_at DESC LIMIT $${params.length}`
  return { text, params }
}
