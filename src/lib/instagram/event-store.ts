/**
 * Durable inbox for validated Instagram webhook events.
 *
 * Uses the shared Meta event store over the `instagram_events` table.
 * Without DATABASE_URL the store resolves to null and the caller fails closed.
 */
import { resolveMetaEventStore, type MetaEvent } from '@/lib/meta/event-store'

export type EventInsertResult = 'inserted' | 'duplicate'

export interface InstagramEventStore {
  insertIfAbsent(
    event: MetaEvent & { platform: 'instagram' },
    receivedAt: Date,
  ): Promise<EventInsertResult>
}

const TABLE = 'instagram_events'

export function resolveInstagramEventStore(): InstagramEventStore | null {
  const store = resolveMetaEventStore(TABLE)
  if (!store) return null

  return {
    async insertIfAbsent(
      event: MetaEvent & { platform: 'instagram' },
      receivedAt: Date,
    ): Promise<EventInsertResult> {
      return store.insertIfAbsent(
        {
          dedupeKey: event.dedupeKey,
          eventType: event.eventType,
          field: event.field,
          platform: event.platform,
          accountId: event.accountId,
          objectId: event.objectId,
          status: event.status,
          providerTimestamp: event.providerTimestamp,
          payload: event.payload,
        },
        receivedAt,
      )
    },
  }
}
