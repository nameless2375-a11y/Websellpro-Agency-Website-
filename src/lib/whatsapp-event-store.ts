/**
 * Durable inbox for validated WhatsApp webhook events.
 *
 * Neon Postgres adapter for the Vercel Marketplace integration
 * `websellpro-whatsapp-events` (DATABASE_URL, Preview and Development only).
 * The table and its migration live in db/migrations/ and the schema is
 * documented in docs/integrations/meta-whatsapp-cloud-api.md.
 *
 * The client is created lazily per resolved store, never at module import, so
 * a missing DATABASE_URL (for example during a production build) is inert.
 * There is deliberately no in-memory or filesystem fallback: without the
 * database the route fails closed with HTTP 503 instead of losing events.
 */
import { neon } from '@neondatabase/serverless'
import type { NormalisedWhatsAppEvent } from './whatsapp-webhook'
import { agencyDatabaseUrl } from '@/lib/db/connection'

export type EventInsertResult = 'inserted' | 'duplicate'

export interface WhatsAppEventStore {
  /**
   * Persist one event atomically.
   *
   * MUST return 'duplicate' and write nothing when `event.dedupeKey` already
   * exists (UNIQUE constraint + ON CONFLICT DO NOTHING, or equivalent).
   * MUST throw when the event was not durably accepted.
   */
  insertIfAbsent(
    event: NormalisedWhatsAppEvent,
    receivedAt: Date,
  ): Promise<EventInsertResult>
}

/**
 * One statement, so deduplication is decided by the unique constraint rather
 * than by a racy SELECT-then-INSERT. `RETURNING id` is what distinguishes a new
 * row from a conflict: zero rows means the event was already stored.
 */
const INSERT_EVENT_SQL = `
INSERT INTO whatsapp_events
  (dedupe_key, event_type, field, waba_id, phone_number_id, object_id, status,
   provider_timestamp, payload, received_at)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10)
ON CONFLICT (dedupe_key) DO NOTHING
RETURNING id
`

/** Builds a store over an explicit connection string (used by tests and the resolver). */
export function createNeonEventStore(databaseUrl: string): WhatsAppEventStore {
  const sql = neon(databaseUrl)

  return {
    async insertIfAbsent(
      event: NormalisedWhatsAppEvent,
      receivedAt: Date,
    ): Promise<EventInsertResult> {
      const rows = await sql.query(INSERT_EVENT_SQL, [
        event.dedupeKey,
        event.eventType,
        event.field,
        event.wabaId,
        event.phoneNumberId,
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

/**
 * Returns the configured durable store, or null when DATABASE_URL is absent.
 *
 * Never returns an in-memory or filesystem-backed store: the only adapter is
 * Neon Postgres, and the caller answers 503 when this returns null.
 */
export function resolveWhatsAppEventStore(): WhatsAppEventStore | null {
  const databaseUrl = agencyDatabaseUrl()
  if (!databaseUrl) return null
  return createNeonEventStore(databaseUrl)
}
