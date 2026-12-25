import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import {
  canonicalJson,
  constantTimeEqual,
  parseWebhookPayload,
  verifySignature,
} from './whatsapp-webhook'

const APP_SECRET = 'synthetic-app-secret-for-unit-tests'

function sign(body: string, secret = APP_SECRET) {
  return `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`
}

function envelope(entry: unknown[]) {
  return { object: 'whatsapp_business_account', entry }
}

function messagesValue(overrides: Record<string, unknown> = {}) {
  return {
    messaging_product: 'whatsapp',
    metadata: { display_phone_number: '919104641180', phone_number_id: '1292519037277990' },
    contacts: [{ profile: { name: 'Synthetic Customer' }, wa_id: '919000000000' }],
    messages: [
      {
        from: '919000000000',
        id: 'wamid.SYNTHETIC0001',
        timestamp: '1765000000',
        type: 'text',
        text: { body: 'Synthetic webhook message' },
      },
    ],
    ...overrides,
  }
}

describe('canonicalJson', () => {
  it('sorts object keys recursively while preserving array order', () => {
    const a = { b: 1, a: { d: [2, 1], c: 'x' } }
    const b = { a: { c: 'x', d: [2, 1] }, b: 1 }
    expect(canonicalJson(a)).toBe(canonicalJson(b))
    expect(canonicalJson([1, 2])).not.toBe(canonicalJson([2, 1]))
  })

  it('encodes undefined safely', () => {
    expect(canonicalJson(undefined)).toBe('null')
  })
})

describe('constantTimeEqual', () => {
  it('accepts equal values and rejects different ones', () => {
    expect(constantTimeEqual('verify-token', 'verify-token')).toBe(true)
    expect(constantTimeEqual('verify-token', 'verify-tokeX')).toBe(false)
    expect(constantTimeEqual('short', 'a-much-longer-value')).toBe(false)
    expect(constantTimeEqual('', '')).toBe(true)
  })
})

describe('verifySignature', () => {
  const body = '{"object":"whatsapp_business_account"}'
  const raw = Buffer.from(body)

  it('accepts a signature computed over the exact raw bytes', () => {
    expect(verifySignature(raw, sign(body), APP_SECRET)).toBe(true)
  })

  it('rejects a signature from another secret', () => {
    expect(verifySignature(raw, sign(body, 'another-secret'), APP_SECRET)).toBe(false)
  })

  it('rejects a tampered body', () => {
    const tampered = Buffer.from(`${body} `)
    expect(verifySignature(tampered, sign(body), APP_SECRET)).toBe(false)
  })

  it.each([
    ['missing', null],
    ['empty', ''],
    ['wrong prefix', `sha1=${'a'.repeat(40)}`],
    ['not hex', `sha256=${'z'.repeat(64)}`],
    ['truncated', `sha256=${'a'.repeat(63)}`],
  ])('rejects a %s header', (_label, header) => {
    expect(verifySignature(raw, header, APP_SECRET)).toBe(false)
  })
})

describe('parseWebhookPayload', () => {
  it('parses a message event with its identifiers', () => {
    const result = parseWebhookPayload(envelope([{ id: 'WABA', changes: [{ field: 'messages', value: messagesValue() }] }]))
    if (!result.ok) throw new Error('expected a valid payload')
    expect(result.events).toHaveLength(1)
    expect(result.events[0]).toMatchObject({
      eventType: 'message',
      field: 'messages',
      wabaId: 'WABA',
      phoneNumberId: '1292519037277990',
      objectId: 'wamid.SYNTHETIC0001',
      status: null,
      providerTimestamp: 1765000000,
    })
    expect(result.events[0].payload).toMatchObject({ type: 'text' })
    expect(result.events[0].dedupeKey).toMatch(/^[0-9a-f]{64}$/)
  })

  it('gives one message the same identity on retry regardless of key order', () => {
    const value = messagesValue()
    const first = parseWebhookPayload(envelope([{ id: 'WABA', changes: [{ field: 'messages', value }] }]))
    const reordered = {
      messages: value.messages,
      contacts: value.contacts,
      metadata: value.metadata,
      messaging_product: 'whatsapp',
    }
    const second = parseWebhookPayload(envelope([{ id: 'WABA', changes: [{ field: 'messages', value: reordered }] }]))
    if (!first.ok || !second.ok) throw new Error('expected valid payloads')
    expect(second.events[0].dedupeKey).toBe(first.events[0].dedupeKey)
  })

  it('falls back to the canonical payload when a message has no id', () => {
    const message = { from: '919000000000', timestamp: '1765000000', type: 'text', text: { body: 'No id' } }
    const value = messagesValue({ messages: [message] })
    const first = parseWebhookPayload(envelope([{ id: 'WABA', changes: [{ field: 'messages', value }] }]))
    const second = parseWebhookPayload(
      envelope([{ id: 'WABA', changes: [{ field: 'messages', value: messagesValue({ messages: [{ text: { body: 'No id' }, type: 'text', timestamp: '1765000000', from: '919000000000' }] }) }] }]),
    )
    if (!first.ok || !second.ok) throw new Error('expected valid payloads')
    expect(first.events[0].objectId).toBeNull()
    expect(second.events[0].dedupeKey).toBe(first.events[0].dedupeKey)
  })

  it('treats each status transition as its own event but dedupes a retry', () => {
    const status = { id: 'wamid.SYNTHETIC0001', status: 'delivered', timestamp: '1765000010', recipient_id: '919000000000' }
    const delivered = parseWebhookPayload(envelope([{ id: 'WABA', changes: [{ field: 'messages', value: { statuses: [status] } }] }]))
    const deliveredRetry = parseWebhookPayload(envelope([{ id: 'WABA', changes: [{ field: 'messages', value: { statuses: [status] } }] }]))
    const read = parseWebhookPayload(
      envelope([{ id: 'WABA', changes: [{ field: 'messages', value: { statuses: [{ ...status, status: 'read', timestamp: '1765000020' }] } }] }]),
    )
    if (!delivered.ok || !deliveredRetry.ok || !read.ok) throw new Error('expected valid payloads')
    expect(delivered.events[0]).toMatchObject({ eventType: 'status', status: 'delivered', objectId: 'wamid.SYNTHETIC0001' })
    expect(deliveredRetry.events[0].dedupeKey).toBe(delivered.events[0].dedupeKey)
    expect(read.events[0].dedupeKey).not.toBe(delivered.events[0].dedupeKey)
  })

  it('flattens multiple entries and changes', () => {
    const result = parseWebhookPayload(
      envelope([
        {
          id: 'WABA-1',
          changes: [
            { field: 'messages', value: messagesValue() },
            { field: 'messages', value: { statuses: [{ id: 'wamid.SYNTHETIC0002', status: 'sent', timestamp: '1765000005' }] } },
          ],
        },
        { id: 'WABA-2', changes: [{ field: 'messages', value: messagesValue({ messages: [{ id: 'wamid.SYNTHETIC0003', timestamp: '1765000006' }] }) }] },
      ]),
    )
    if (!result.ok) throw new Error('expected a valid payload')
    expect(result.events.map((event) => event.eventType)).toEqual(['message', 'status', 'message'])
    expect(result.events.map((event) => event.wabaId)).toEqual(['WABA-1', 'WABA-1', 'WABA-2'])
  })

  it('stores an unrecognised change field as an "other" event instead of dropping it', () => {
    const result = parseWebhookPayload(
      envelope([{ id: 'WABA', changes: [{ field: 'account_update', value: { event: 'VERIFIED_ACCOUNT' } }] }]),
    )
    if (!result.ok) throw new Error('expected a valid payload')
    expect(result.events).toHaveLength(1)
    expect(result.events[0]).toMatchObject({ eventType: 'other', field: 'account_update', payload: { event: 'VERIFIED_ACCOUNT' } })
  })

  it('stores a messages change that carries neither messages nor statuses', () => {
    const result = parseWebhookPayload(
      envelope([{ id: 'WABA', changes: [{ field: 'messages', value: { errors: [{ code: 131026 }] } }] }]),
    )
    if (!result.ok) throw new Error('expected a valid payload')
    expect(result.events[0]).toMatchObject({ eventType: 'other', field: 'messages' })
  })

  it.each([
    ['null', null],
    ['a string', 'hello'],
    ['an array', []],
    ['a foreign object', { object: 'page', entry: [] }],
    ['missing entry', { object: 'whatsapp_business_account' }],
    ['empty entry', { object: 'whatsapp_business_account', entry: [] }],
    ['entry without changes', { object: 'whatsapp_business_account', entry: [{ id: 'WABA' }] }],
    ['change without field', { object: 'whatsapp_business_account', entry: [{ id: 'WABA', changes: [{ value: {} }] }] }],
    ['change without value', { object: 'whatsapp_business_account', entry: [{ id: 'WABA', changes: [{ field: 'messages' }] }] }],
    ['a non-object message', { object: 'whatsapp_business_account', entry: [{ id: 'WABA', changes: [{ field: 'messages', value: { messages: ['nope'] } }] }] }],
    ['a non-object status', { object: 'whatsapp_business_account', entry: [{ id: 'WABA', changes: [{ field: 'messages', value: { statuses: [42] } }] }] }],
  ])('rejects %s', (_label, payload) => {
    expect(parseWebhookPayload(payload)).toEqual({ ok: false })
  })
})
