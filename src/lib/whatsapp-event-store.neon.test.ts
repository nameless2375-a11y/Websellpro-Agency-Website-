// @vitest-environment node
/**
 * Integration smoke test against the real Neon Postgres database.
 *
 * Skipped unless DATABASE_URL is present. Run it with the Preview variables
 * injected by Vercel, never by pasting a connection string:
 *
 *   vercel env run -e preview -- pnpm vitest run src/lib/whatsapp-event-store.neon.test.ts
 *
 * Synthetic data only. Every row is namespaced by a per-run UUID and deleted by
 * its exact dedupe key afterwards. Nothing prints payloads, phone numbers,
 * message text or connection details.
 */
import { createHash, randomUUID } from 'node:crypto'
import { neon } from '@neondatabase/serverless'
import { afterAll, describe, expect, it } from 'vitest'
import { createNeonEventStore } from './whatsapp-event-store'
import type { NormalisedWhatsAppEvent } from './whatsapp-webhook'

const databaseUrl = process.env.DATABASE_URL
const sql = databaseUrl ? neon(databaseUrl) : null
const store = databaseUrl ? createNeonEventStore(databaseUrl) : null

const runId = randomUUID()
const createdKeys = new Set<string>()
let cleanedRows = 0

function eventKey(label: string): string {
  const key = createHash('sha256').update(`whatsapp:synthetic-test:${runId}:${label}`).digest('hex')
  createdKeys.add(key)
  return key
}

function syntheticEvent(
  label: string,
  overrides: Partial<NormalisedWhatsAppEvent> = {},
): NormalisedWhatsAppEvent {
  return {
    dedupeKey: eventKey(label),
    eventType: 'message',
    field: 'messages',
    wabaId: 'WABA-SYNTHETIC-TEST',
    phoneNumberId: '000000000000000',
    objectId: `wamid.SYNTHETIC.${runId}.${label}`,
    status: null,
    providerTimestamp: 1765000000,
    payload: { synthetic_test_run: runId, label, type: 'text' },
    ...overrides,
  }
}

const receivedAt = new Date('2026-12-09T10:00:00.000Z')

async function countByKey(key: string): Promise<number> {
  const rows = await sql!.query('SELECT count(*)::int AS count FROM whatsapp_events WHERE dedupe_key = $1', [key])
  return (rows[0] as { count: number }).count
}

afterAll(async () => {
  if (!sql) return
  for (const key of createdKeys) {
    const rows = (await sql.query('DELETE FROM whatsapp_events WHERE dedupe_key = $1 RETURNING id', [key])) as unknown[]
    cleanedRows += rows.length
  }
  console.log(`[neon-smoke] cleaned ${cleanedRows} synthetic rows`)
})

describe.skipIf(!databaseUrl)('Neon Postgres event store (real Preview database)', () => {
  it('1. connects to the database', async () => {
    const rows = await sql!.query('SELECT 1 AS ok')
    expect((rows[0] as { ok: number }).ok).toBe(1)
  })

  it('2. has the required schema', async () => {
    const columns = await sql!.query(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema = current_schema() AND table_name = 'whatsapp_events'`,
    )
    const names = columns.map((row) => (row as { column_name: string }).column_name)
    expect(names).toEqual(
      expect.arrayContaining([
        'id',
        'dedupe_key',
        'event_type',
        'field',
        'waba_id',
        'phone_number_id',
        'object_id',
        'status',
        'provider_timestamp',
        'payload',
        'received_at',
      ]),
    )

    const indexes = await sql!.query(
      `SELECT indexname FROM pg_indexes
       WHERE schemaname = current_schema() AND tablename = 'whatsapp_events'`,
    )
    const indexNames = indexes.map((row) => (row as { indexname: string }).indexname)
    expect(indexNames).toEqual(
      expect.arrayContaining([
        'whatsapp_events_dedupe_key_key',
        'whatsapp_events_type_received_idx',
        'whatsapp_events_object_idx',
      ]),
    )
  })

  it('3. inserts a synthetic message event', async () => {
    const event = syntheticEvent('message-1')
    await expect(store!.insertIfAbsent(event, receivedAt)).resolves.toBe('inserted')
    expect(await countByKey(event.dedupeKey)).toBe(1)
  })

  it('4. returns duplicate when the identical event is re-inserted', async () => {
    const event = syntheticEvent('message-1-retry')
    expect(await store!.insertIfAbsent(event, receivedAt)).toBe('inserted')
    await expect(store!.insertIfAbsent(event, receivedAt)).resolves.toBe('duplicate')
    expect(await countByKey(event.dedupeKey)).toBe(1)
  })

  it('5. inserts a second independent event', async () => {
    const event = syntheticEvent('message-2')
    await expect(store!.insertIfAbsent(event, receivedAt)).resolves.toBe('inserted')
    expect(await countByKey(event.dedupeKey)).toBe(1)
  })

  it('6. inserts a status transition', async () => {
    const event = syntheticEvent('status-delivered', {
      eventType: 'status',
      objectId: `wamid.SYNTHETIC.${runId}.status`,
      status: 'delivered',
    })
    await expect(store!.insertIfAbsent(event, receivedAt)).resolves.toBe('inserted')
    expect(await countByKey(event.dedupeKey)).toBe(1)
  })

  it('7. returns duplicate when the same status transition is replayed', async () => {
    const event = syntheticEvent('status-read-replay', {
      eventType: 'status',
      objectId: `wamid.SYNTHETIC.${runId}.status`,
      status: 'read',
    })
    expect(await store!.insertIfAbsent(event, receivedAt)).toBe('inserted')
    await expect(store!.insertIfAbsent(event, receivedAt)).resolves.toBe('duplicate')
    expect(await countByKey(event.dedupeKey)).toBe(1)
  })

  it('8. inserts a different status transition for the same message', async () => {
    const delivered = syntheticEvent('same-message-delivered', {
      eventType: 'status',
      objectId: `wamid.SYNTHETIC.${runId}.same`,
      status: 'delivered',
    })
    const read = syntheticEvent('same-message-read', {
      eventType: 'status',
      objectId: `wamid.SYNTHETIC.${runId}.same`,
      status: 'read',
    })
    expect(await store!.insertIfAbsent(delivered, receivedAt)).toBe('inserted')
    expect(await store!.insertIfAbsent(read, receivedAt)).toBe('inserted')
    expect(delivered.dedupeKey).not.toBe(read.dedupeKey)
  })

  it('9. concurrent inserts of the same event create exactly one row', async () => {
    const event = syntheticEvent('concurrent')
    const results = await Promise.all(
      Array.from({ length: 5 }, () => store!.insertIfAbsent(event, receivedAt)),
    )
    expect(results.filter((result) => result === 'inserted')).toHaveLength(1)
    expect(results.filter((result) => result === 'duplicate')).toHaveLength(4)
    expect(await countByKey(event.dedupeKey)).toBe(1)
  })

  it('10. surfaces a database failure instead of acknowledging', async () => {
    const failingStore = createNeonEventStore('postgresql://nobody:nobody@127.0.0.1:1/unreachable')
    await expect(failingStore.insertIfAbsent(syntheticEvent('unreachable'), receivedAt)).rejects.toThrow()
  })
})
