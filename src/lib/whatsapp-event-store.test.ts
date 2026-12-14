import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { NormalisedWhatsAppEvent } from './whatsapp-webhook'

const state = vi.hoisted(() => ({ query: vi.fn() }))

vi.mock('@neondatabase/serverless', () => ({
  neon: () => ({ query: state.query }),
}))

import { createNeonEventStore, resolveWhatsAppEventStore } from './whatsapp-event-store'

const DATABASE_URL = 'postgresql://synthetic:synthetic@example.invalid/websellpro'
const RECEIVED_AT = new Date('2026-12-09T10:00:00.000Z')

function messageEvent(overrides: Partial<NormalisedWhatsAppEvent> = {}): NormalisedWhatsAppEvent {
  return {
    dedupeKey: 'a'.repeat(64),
    eventType: 'message',
    field: 'messages',
    wabaId: 'WABA-SYNTHETIC',
    phoneNumberId: '1292519037277990',
    objectId: 'wamid.SYNTHETIC0001',
    status: null,
    providerTimestamp: 1765000000,
    payload: { id: 'wamid.SYNTHETIC0001', type: 'text', text: { body: 'Synthetic' } },
    ...overrides,
  }
}

describe('resolveWhatsAppEventStore', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('returns null without DATABASE_URL', () => {
    vi.stubEnv('DATABASE_URL', '')
    expect(resolveWhatsAppEventStore()).toBeNull()
  })

  it('returns a store when DATABASE_URL is configured', () => {
    vi.stubEnv('DATABASE_URL', DATABASE_URL)
    const store = resolveWhatsAppEventStore()
    expect(store).not.toBeNull()
    expect(typeof store?.insertIfAbsent).toBe('function')
  })

  it('does not touch the database when the store is only constructed', () => {
    createNeonEventStore(DATABASE_URL)
    expect(state.query).not.toHaveBeenCalled()
  })
})

describe('createNeonEventStore.insertIfAbsent', () => {
  beforeEach(() => {
    state.query.mockReset()
  })

  it('returns "inserted" when the row was created', async () => {
    state.query.mockResolvedValue([{ id: '1' }])
    await expect(createNeonEventStore(DATABASE_URL).insertIfAbsent(messageEvent(), RECEIVED_AT)).resolves.toBe('inserted')
  })

  it('returns "duplicate" when ON CONFLICT DO NOTHING returned no row', async () => {
    state.query.mockResolvedValue([])
    await expect(createNeonEventStore(DATABASE_URL).insertIfAbsent(messageEvent(), RECEIVED_AT)).resolves.toBe('duplicate')
  })

  it('propagates a database failure instead of acknowledging the event', async () => {
    state.query.mockRejectedValue(new Error('synthetic connection failure'))
    await expect(createNeonEventStore(DATABASE_URL).insertIfAbsent(messageEvent(), RECEIVED_AT)).rejects.toThrow(
      'synthetic connection failure',
    )
  })

  it('inserts atomically with the unique key and the normalised fields', async () => {
    state.query.mockResolvedValue([{ id: '1' }])
    const event = messageEvent()
    await createNeonEventStore(DATABASE_URL).insertIfAbsent(event, RECEIVED_AT)

    expect(state.query).toHaveBeenCalledTimes(1)
    const [sqlText, params] = state.query.mock.calls[0] as [string, unknown[]]
    expect(sqlText).toContain('INSERT INTO whatsapp_events')
    expect(sqlText).toContain('ON CONFLICT (dedupe_key) DO NOTHING')
    expect(sqlText).toContain('RETURNING id')
    expect(params).toEqual([
      event.dedupeKey,
      'message',
      'messages',
      'WABA-SYNTHETIC',
      '1292519037277990',
      'wamid.SYNTHETIC0001',
      null,
      new Date(1765000000 * 1000),
      JSON.stringify(event.payload),
      RECEIVED_AT,
    ])
  })

  it('stores a null provider timestamp as null', async () => {
    state.query.mockResolvedValue([{ id: '1' }])
    await createNeonEventStore(DATABASE_URL).insertIfAbsent(messageEvent({ providerTimestamp: null }), RECEIVED_AT)
    const [, params] = state.query.mock.calls[0] as [string, unknown[]]
    expect(params[7]).toBeNull()
  })
})
