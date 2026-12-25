/**
 * Shared durable event inbox for Meta webhook events (WhatsApp + Instagram).
 *
 * Generic Neon Postgres adapter parameterised by table name. Each platform
 * has its own table (whatsapp_events, instagram_events) with the same shape,
 * so a single adapter implementation serves both. Deduplication is decided by
 * the UNIQUE constraint on dedupe_key (INSERT … ON CONFLICT DO NOTHING,
 * RETURNING id) — no racy SELECT-then-INSERT.
 *
 * The client is created lazily per resolved store, never at module import, so
 * a missing DATABASE_URL is inert. Without a database the store resolves to
 * null and the caller fails closed (HTTP 503).
 */
import { neon } from '@neondatabase/serverless'
import { agencyDatabaseUrl } from '@/lib/db/connection'

export type EventInsertResult = 'inserted' | 'duplicate'

export interface MetaEvent {
  dedupeKey: string
  eventType: string
  field: string
  platform: string
  accountId: string | null
  objectId: string | null
  status: string | null
  providerTimestamp: number | null
  payload: Record<string, unknown>
}

export interface MetaEventStore {
  insertIfAbsent(event: MetaEvent, receivedAt: Date): Promise<EventInsertResult>
}

const INSERT_EVENT_SQL = (table: string) => `
INSERT INTO ${table}
  (dedupe_key, event_type, field, platform, account_id, object_id, status,
   provider_timestamp, payload, received_at)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10)
ON CONFLICT (dedupe_key) DO NOTHING
RETURNING id
`

export function createNeonEventStore(
  databaseUrl: string,
  { table }: { table: string },
): MetaEventStore {
  const sql = neon(databaseUrl)

  return {
    async insertIfAbsent(
      event: MetaEvent,
      receivedAt: Date,
    ): Promise<EventInsertResult> {
      const rows = await sql.query(INSERT_EVENT_SQL(table), [
        event.dedupeKey,
        event.eventType,
        event.field,
        event.platform,
        event.accountId,
        event.objectId,
        event.status,
        event.providerTimestamp === null ? null : new Date(event.providerTimestamp * 1000),
        JSON.stringify(event.payload),
        receivedAt,
      ])
      return rows.length > 0 ? 'inserted' : 'duplicate'
    },
  }
}

/** Returns the configured durable store for a table, or null when DATABASE_URL is absent. */
export function resolveMetaEventStore(
  table: string,
): MetaEventStore | null {
  const databaseUrl = agencyDatabaseUrl()
  if (!databaseUrl) return null
  return createNeonEventStore(databaseUrl, { table })
}
