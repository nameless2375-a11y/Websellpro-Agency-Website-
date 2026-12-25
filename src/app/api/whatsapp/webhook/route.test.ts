import { createHmac } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { EventInsertResult, WhatsAppEventStore } from '@/lib/whatsapp-event-store'
import { signForwardedEvent } from '@/lib/whatsapp-forwarder'
import { MAX_WEBHOOK_BODY_BYTES, type NormalisedWhatsAppEvent } from '@/lib/whatsapp-webhook'
import { GET, POST } from './route'

const state = vi.hoisted(() => ({ store: null as WhatsAppEventStore | null }))

vi.mock('@/lib/whatsapp-event-store', () => ({
  resolveWhatsAppEventStore: () => state.store,
}))

class MemoryStore implements WhatsAppEventStore {
  readonly events: NormalisedWhatsAppEvent[] = []
  private readonly keys = new Set<string>()
  fail = false

  async insertIfAbsent(event: NormalisedWhatsAppEvent): Promise<EventInsertResult> {
    if (this.fail) throw new Error('synthetic store failure')
    if (this.keys.has(event.dedupeKey)) return 'duplicate'
    this.keys.add(event.dedupeKey)
    this.events.push(event)
    return 'inserted'
  }
}

const ROUTE_URL = 'http://localhost:3000/api/whatsapp/webhook'
const APP_SECRET = 'synthetic-app-secret-for-route-tests'
const VERIFY_TOKEN = 'synthetic-verify-token-for-tests'
const FORWARD_URL = 'https://automation.example.com/webhook/whatsapp'
const FORWARD_SECRET = 'synthetic-forwarding-secret-0123456789abcdef'
const EXPECTED_WABA_ID = 'WABA-TEST'
const EXPECTED_PHONE_NUMBER_ID = '1292519037277990'
const ENV_KEYS = [
  'META_APP_SECRET',
  'META_WHATSAPP_VERIFY_TOKEN',
  'WHATSAPP_FORWARDING_URL',
  'WHATSAPP_FORWARDING_SECRET',
  'META_WHATSAPP_BUSINESS_ACCOUNT_ID',
  'META_WHATSAPP_PHONE_NUMBER_ID',
] as const
const originalEnv = new Map(ENV_KEYS.map((key) => [key, process.env[key]]))
const fetchMock = vi.fn()

function setEnv(
  env: Partial<Record<(typeof ENV_KEYS)[number], string | undefined>> = {},
) {
  for (const key of ENV_KEYS) delete process.env[key]
  process.env.META_WHATSAPP_BUSINESS_ACCOUNT_ID = EXPECTED_WABA_ID
  process.env.META_WHATSAPP_PHONE_NUMBER_ID = EXPECTED_PHONE_NUMBER_ID
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
}

function restoreEnv() {
  for (const key of ENV_KEYS) {
    const value = originalEnv.get(key)
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
}

function sign(body: string, secret = APP_SECRET) {
  return `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`
}

function post(body: string, signature: string | null = sign(body)) {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (signature !== null) headers['x-hub-signature-256'] = signature
  return new Request(ROUTE_URL, { method: 'POST', headers, body })
}

function get(params: Record<string, string>, url = ROUTE_URL) {
  const target = new URL(url)
  for (const [key, value] of Object.entries(params)) target.searchParams.set(key, value)
  return new Request(target.toString())
}

const json = (value: unknown) => JSON.stringify(value)

function messagePayload(id = 'wamid.ROUTE0001') {
  return {
    object: 'whatsapp_business_account',
    entry: [
      {
        id: EXPECTED_WABA_ID,
        changes: [
          {
            field: 'messages',
            value: {
              messaging_product: 'whatsapp',
              metadata: { display_phone_number: '919104641180', phone_number_id: EXPECTED_PHONE_NUMBER_ID },
              contacts: [{ profile: { name: 'Synthetic Customer' }, wa_id: '919000000000' }],
              messages: [
                {
                  from: '919000000000',
                  id,
                  timestamp: '1765000000',
                  type: 'text',
                  text: { body: 'Synthetic webhook body text' },
                },
              ],
            },
          },
        ],
      },
    ],
  }
}

describe('GET /api/whatsapp/webhook', () => {
  beforeEach(() => {
    setEnv({ META_WHATSAPP_VERIFY_TOKEN: VERIFY_TOKEN })
  })

  afterEach(() => {
    restoreEnv()
  })

  it('returns the exact challenge for a valid Meta verification', async () => {
    const response = await GET(get({ 'hub.mode': 'subscribe', 'hub.verify_token': VERIFY_TOKEN, 'hub.challenge': '1158201444' }))
    expect(response.status).toBe(200)
    expect(await response.text()).toBe('1158201444')
    expect(response.headers.get('content-type')).toContain('text/plain')
  })

  it('rejects an incorrect verify token', async () => {
    const response = await GET(get({ 'hub.mode': 'subscribe', 'hub.verify_token': 'wrong', 'hub.challenge': '1158201444' }))
    expect(response.status).toBe(403)
  })

  it('rejects a missing verify token', async () => {
    const response = await GET(get({ 'hub.mode': 'subscribe', 'hub.challenge': '1158201444' }))
    expect(response.status).toBe(403)
  })

  it('rejects a wrong hub mode', async () => {
    const response = await GET(get({ 'hub.mode': 'unsubscribe', 'hub.verify_token': VERIFY_TOKEN, 'hub.challenge': '1158201444' }))
    expect(response.status).toBe(403)
  })

  it('rejects a missing challenge', async () => {
    const response = await GET(get({ 'hub.mode': 'subscribe', 'hub.verify_token': VERIFY_TOKEN }))
    expect(response.status).toBe(403)
  })

  it('fails safely when the verify token is not configured', async () => {
    delete process.env.META_WHATSAPP_VERIFY_TOKEN
    const response = await GET(get({ 'hub.mode': 'subscribe', 'hub.verify_token': VERIFY_TOKEN, 'hub.challenge': '1158201444' }))
    expect(response.status).toBe(403)
  })
})

describe('POST /api/whatsapp/webhook', () => {
  beforeEach(() => {
    state.store = new MemoryStore()
    setEnv({ META_APP_SECRET: APP_SECRET, META_WHATSAPP_VERIFY_TOKEN: VERIFY_TOKEN })
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    restoreEnv()
    vi.unstubAllGlobals()
  })

  it('accepts a valid signature and stores the message event', async () => {
    const response = await POST(post(json(messagePayload())))
    expect(response.status).toBe(200)
    const store = state.store as MemoryStore
    expect(store.events).toHaveLength(1)
    expect(store.events[0]).toMatchObject({
      eventType: 'message',
      objectId: 'wamid.ROUTE0001',
      phoneNumberId: '1292519037277990',
      wabaId: 'WABA-TEST',
      providerTimestamp: 1765000000,
    })
  })

  it('stores a status event', async () => {
    const body = json({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'WABA-TEST',
          changes: [
            {
              field: 'messages',
              value: {
                messaging_product: 'whatsapp',
                metadata: { phone_number_id: '1292519037277990' },
                statuses: [{ id: 'wamid.ROUTE0001', status: 'delivered', timestamp: '1765000010', recipient_id: '919000000000' }],
              },
            },
          ],
        },
      ],
    })
    const response = await POST(post(body))
    expect(response.status).toBe(200)
    const store = state.store as MemoryStore
    expect(store.events).toHaveLength(1)
    expect(store.events[0]).toMatchObject({ eventType: 'status', objectId: 'wamid.ROUTE0001', status: 'delivered' })
  })

  it('stores read and failed status transitions as distinct events', async () => {
    const body = json({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'WABA-TEST',
          changes: [
            {
              field: 'messages',
              value: {
                messaging_product: 'whatsapp',
                metadata: { phone_number_id: '1292519037277990' },
                statuses: [
                  { id: 'wamid.ROUTE0001', status: 'read', timestamp: '1765000020', recipient_id: '919000000000' },
                  {
                    id: 'wamid.ROUTE0001',
                    status: 'failed',
                    timestamp: '1765000030',
                    recipient_id: '919000000000',
                    errors: [{ code: 131000, title: 'Something went wrong' }],
                  },
                ],
              },
            },
          ],
        },
      ],
    })
    const response = await POST(post(body))
    expect(response.status).toBe(200)
    const store = state.store as MemoryStore
    expect(store.events.map((event) => event.status)).toEqual(['read', 'failed'])
    expect(store.events[0].dedupeKey).not.toBe(store.events[1].dedupeKey)
  })

  it('parses multiple entries and changes in one delivery', async () => {
    const body = json({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: EXPECTED_WABA_ID,
          changes: [
            messagePayload('wamid.ROUTE0001').entry[0].changes[0],
            {
              field: 'messages',
              value: {
                messaging_product: 'whatsapp',
                metadata: { phone_number_id: EXPECTED_PHONE_NUMBER_ID },
                statuses: [{ id: 'wamid.ROUTE0002', status: 'sent', timestamp: '1765000005' }],
              },
            },
          ],
        },
        messagePayload('wamid.ROUTE0003').entry[0],
      ],
    })
    const response = await POST(post(body))
    expect(response.status).toBe(200)
    const store = state.store as MemoryStore
    expect(store.events).toHaveLength(3)
    expect(store.events.map((event) => event.objectId)).toEqual([
      'wamid.ROUTE0001',
      'wamid.ROUTE0002',
      'wamid.ROUTE0003',
    ])
  })

  it('does not create a second record when Meta retries the same delivery', async () => {
    const body = json(messagePayload())
    expect((await POST(post(body))).status).toBe(200)
    expect((await POST(post(body))).status).toBe(200)
    const store = state.store as MemoryStore
    expect(store.events).toHaveLength(1)
  })

  it('rejects an invalid signature', async () => {
    const body = json(messagePayload())
    const response = await POST(post(body, sign(body, 'another-secret')))
    expect(response.status).toBe(403)
    expect((state.store as MemoryStore).events).toHaveLength(0)
  })

  it('rejects a missing signature', async () => {
    const response = await POST(post(json(messagePayload()), null))
    expect(response.status).toBe(403)
    expect((state.store as MemoryStore).events).toHaveLength(0)
  })

  it('rejects a tampered payload carrying a signature for the original', async () => {
    const original = json(messagePayload())
    const tampered = json(messagePayload('wamid.TAMPERED'))
    const response = await POST(post(tampered, sign(original)))
    expect(response.status).toBe(403)
    expect((state.store as MemoryStore).events).toHaveLength(0)
  })

  it('rejects malformed JSON even with a valid signature', async () => {
    const body = '{"object":"whatsapp_business_account",'
    const response = await POST(post(body))
    expect(response.status).toBe(400)
    expect((state.store as MemoryStore).events).toHaveLength(0)
  })

  it('rejects a payload that is not a WhatsApp Business Account envelope', async () => {
    const response = await POST(post(json({ object: 'page', entry: [] })))
    expect(response.status).toBe(400)
    expect((state.store as MemoryStore).events).toHaveLength(0)
  })

  it('handles an unsupported change safely by storing it as an "other" event', async () => {
    const body = json({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: EXPECTED_WABA_ID,
          changes: [
            {
              field: 'account_update',
              value: { event: 'VERIFIED_ACCOUNT', metadata: { phone_number_id: EXPECTED_PHONE_NUMBER_ID } },
            },
          ],
        },
      ],
    })
    const response = await POST(post(body))
    expect(response.status).toBe(200)
    const store = state.store as MemoryStore
    expect(store.events).toHaveLength(1)
    expect(store.events[0]).toMatchObject({ eventType: 'other', field: 'account_update' })
  })

  it('accepts events whose WABA id and phone_number_id match the configured identifiers', async () => {
    const response = await POST(post(json(messagePayload())))
    expect(response.status).toBe(200)
    expect((state.store as MemoryStore).events).toHaveLength(1)
  })

  it('rejects the whole delivery when the WABA id does not match', async () => {
    const payload = messagePayload()
    payload.entry[0].id = 'WABA-OTHER'
    const response = await POST(post(json(payload)))
    expect(response.status).toBe(403)
    expect((state.store as MemoryStore).events).toHaveLength(0)
  })

  it('rejects the whole delivery when phone_number_id does not match, without forwarding', async () => {
    setEnv({
      META_APP_SECRET: APP_SECRET,
      WHATSAPP_FORWARDING_URL: FORWARD_URL,
      WHATSAPP_FORWARDING_SECRET: FORWARD_SECRET,
    })
    const payload = messagePayload()
    payload.entry[0].changes[0].value.metadata.phone_number_id = '9999999999999999'
    const response = await POST(post(json(payload)))
    expect(response.status).toBe(403)
    expect((state.store as MemoryStore).events).toHaveLength(0)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('rejects an event with a missing phone_number_id', async () => {
    const payload = messagePayload()
    delete (payload.entry[0].changes[0].value as { metadata?: unknown }).metadata
    const response = await POST(post(json(payload)))
    expect(response.status).toBe(403)
    expect((state.store as MemoryStore).events).toHaveLength(0)
  })

  it('rejects a mixed delivery when any entry belongs to another account', async () => {
    const payload = messagePayload()
    const other = messagePayload('wamid.ROUTE-OTHER')
    other.entry[0].id = 'WABA-OTHER'
    payload.entry.push(other.entry[0])
    const response = await POST(post(json(payload)))
    expect(response.status).toBe(403)
    expect((state.store as MemoryStore).events).toHaveLength(0)
  })

  it('fails closed when the expected WABA id is not configured', async () => {
    delete process.env.META_WHATSAPP_BUSINESS_ACCOUNT_ID
    const response = await POST(post(json(messagePayload())))
    expect(response.status).toBe(503)
    expect((state.store as MemoryStore).events).toHaveLength(0)
  })

  it('fails closed when the expected phone_number_id is not configured', async () => {
    delete process.env.META_WHATSAPP_PHONE_NUMBER_ID
    const response = await POST(post(json(messagePayload())))
    expect(response.status).toBe(503)
    expect((state.store as MemoryStore).events).toHaveLength(0)
  })

  it('answers 503, not 200, when no durable store is configured', async () => {
    state.store = null
    const response = await POST(post(json(messagePayload())))
    expect(response.status).toBe(503)
  })

  it('answers 503, not 200, when the durable store fails', async () => {
    const store = new MemoryStore()
    store.fail = true
    state.store = store
    const response = await POST(post(json(messagePayload())))
    expect(response.status).toBe(503)
    expect(store.events).toHaveLength(0)
  })

  it('answers 503 when persistence fails partway through a delivery, and a retry deduplicates the stored part', async () => {
    const store = new MemoryStore()
    const insert = store.insertIfAbsent.bind(store)
    let calls = 0
    store.insertIfAbsent = async (event) => {
      calls += 1
      if (calls === 2) throw new Error('synthetic store failure')
      return insert(event)
    }
    state.store = store

    const body = json({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'WABA-TEST',
          changes: [messagePayload('wamid.PARTIAL0001').entry[0].changes[0], messagePayload('wamid.PARTIAL0002').entry[0].changes[0]],
        },
      ],
    })

    // Second event was not durably accepted: the delivery is not acknowledged.
    expect((await POST(post(body))).status).toBe(503)
    expect(store.events).toHaveLength(1)

    // Meta retries the whole delivery: the stored event deduplicates, the rest is stored.
    expect((await POST(post(body))).status).toBe(200)
    expect(store.events.map((event) => event.objectId)).toEqual(['wamid.PARTIAL0001', 'wamid.PARTIAL0002'])
  })

  it('answers 503 without an app secret', async () => {
    delete process.env.META_APP_SECRET
    const response = await POST(post(json(messagePayload())))
    expect(response.status).toBe(503)
  })

  it('rejects an oversized body', async () => {
    const body = 'x'.repeat(MAX_WEBHOOK_BODY_BYTES + 1)
    const response = await POST(post(body))
    expect(response.status).toBe(413)
  })

  it('never logs the payload, phone number, message text, signature or secret', async () => {
    const spies = (['log', 'info', 'warn', 'error'] as const).map((method) =>
      vi.spyOn(console, method).mockImplementation(() => {}),
    )

    const body = json(messagePayload())
    await POST(post(body))
    await POST(post(body, `sha256=${'0'.repeat(64)}`))

    const failing = new MemoryStore()
    failing.fail = true
    state.store = failing
    await POST(post(json(messagePayload('wamid.ROUTE0002'))))

    state.store = null
    await POST(post(json(messagePayload('wamid.ROUTE0003'))))

    const output = spies
      .flatMap((spy) => spy.mock.calls.map((call) => JSON.stringify(call)))
      .join('\n')
    expect(output).toContain('[whatsapp]')
    expect(output).not.toContain('919000000000')
    expect(output).not.toContain('Synthetic webhook body text')
    expect(output).not.toContain(APP_SECRET)
    expect(output).not.toContain(sign(body).slice('sha256='.length))
    expect(output).not.toContain(VERIFY_TOKEN)

    for (const spy of spies) spy.mockRestore()
  })

  it('forwards every validated event when a downstream is configured', async () => {
    setEnv({
      META_APP_SECRET: APP_SECRET,
      WHATSAPP_FORWARDING_URL: FORWARD_URL,
      WHATSAPP_FORWARDING_SECRET: FORWARD_SECRET,
    })
    fetchMock.mockResolvedValue({ ok: true })

    expect((await POST(post(json(messagePayload())))).status).toBe(200)

    const event = (state.store as MemoryStore).events[0]
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as [string, { headers: Record<string, string>; body: string }]
    expect(url).toBe(FORWARD_URL)
    expect(init.headers['x-websellpro-event-id']).toBe(event.dedupeKey)
    expect(init.headers['x-websellpro-signature']).toBe(signForwardedEvent(init.body, FORWARD_SECRET))
    expect(JSON.parse(init.body)).toMatchObject({ id: event.dedupeKey, type: 'message' })
  })

  it('does not forward when no downstream is configured', async () => {
    expect((await POST(post(json(messagePayload())))).status).toBe(200)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('answers 503 after storing when the downstream rejects the event', async () => {
    setEnv({
      META_APP_SECRET: APP_SECRET,
      WHATSAPP_FORWARDING_URL: FORWARD_URL,
      WHATSAPP_FORWARDING_SECRET: FORWARD_SECRET,
    })
    fetchMock.mockResolvedValue({ ok: false })

    expect((await POST(post(json(messagePayload())))).status).toBe(503)
    expect((state.store as MemoryStore).events).toHaveLength(1)
  })

  it('answers 503 when the downstream rejects the forwarding credential', async () => {
    setEnv({
      META_APP_SECRET: APP_SECRET,
      WHATSAPP_FORWARDING_URL: FORWARD_URL,
      WHATSAPP_FORWARDING_SECRET: FORWARD_SECRET,
    })
    fetchMock.mockResolvedValue({ ok: false, status: 401 })

    expect((await POST(post(json(messagePayload())))).status).toBe(503)
  })

  it('answers 503 when the downstream is unreachable', async () => {
    setEnv({
      META_APP_SECRET: APP_SECRET,
      WHATSAPP_FORWARDING_URL: FORWARD_URL,
      WHATSAPP_FORWARDING_SECRET: FORWARD_SECRET,
    })
    fetchMock.mockRejectedValue(new Error('synthetic network failure'))

    expect((await POST(post(json(messagePayload())))).status).toBe(503)
  })

  it('stores the event but answers 503 when forwarding is misconfigured', async () => {
    setEnv({ META_APP_SECRET: APP_SECRET, WHATSAPP_FORWARDING_URL: FORWARD_URL })

    expect((await POST(post(json(messagePayload())))).status).toBe(503)
    expect(fetchMock).not.toHaveBeenCalled()
    expect((state.store as MemoryStore).events).toHaveLength(1)
  })

  it('never logs the forwarding secret or URL when forwarding fails', async () => {
    setEnv({
      META_APP_SECRET: APP_SECRET,
      WHATSAPP_FORWARDING_URL: FORWARD_URL,
      WHATSAPP_FORWARDING_SECRET: FORWARD_SECRET,
    })
    fetchMock.mockRejectedValue(new Error(`synthetic failure with ${FORWARD_SECRET}`))

    const spies = (['log', 'info', 'warn', 'error'] as const).map((method) =>
      vi.spyOn(console, method).mockImplementation(() => {}),
    )

    await POST(post(json(messagePayload())))

    const output = spies.flatMap((spy) => spy.mock.calls.map((call) => JSON.stringify(call))).join('\n')
    expect(output).toContain('[whatsapp]')
    expect(output).not.toContain(FORWARD_SECRET)
    expect(output).not.toContain(FORWARD_URL)
    expect(output).not.toContain('919000000000')
    expect(output).not.toContain('Synthetic webhook body text')

    for (const spy of spies) spy.mockRestore()
  })
})
