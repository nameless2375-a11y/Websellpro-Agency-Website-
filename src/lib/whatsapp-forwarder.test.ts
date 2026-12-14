import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  FORWARD_TIMEOUT_MS,
  MIN_FORWARDING_SECRET_LENGTH,
  buildForwardedEventBody,
  forwardWhatsAppEvent,
  resolveWhatsAppForwarder,
  signForwardedEvent,
} from './whatsapp-forwarder'
import type { NormalisedWhatsAppEvent } from './whatsapp-webhook'

const FORWARD_URL = 'https://automation.example.com/webhook/whatsapp'
const FORWARD_SECRET = 'synthetic-forwarding-secret-0123456789abcdef'

function messageEvent(overrides: Partial<NormalisedWhatsAppEvent> = {}): NormalisedWhatsAppEvent {
  return {
    dedupeKey: 'b'.repeat(64),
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

describe('resolveWhatsAppForwarder', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('is disabled when no URL is configured', () => {
    vi.stubEnv('WHATSAPP_FORWARDING_URL', '')
    vi.stubEnv('WHATSAPP_FORWARDING_SECRET', FORWARD_SECRET)
    expect(resolveWhatsAppForwarder()).toEqual({ status: 'disabled' })
  })

  it('is ready with an HTTPS URL and a long enough secret', () => {
    vi.stubEnv('WHATSAPP_FORWARDING_URL', FORWARD_URL)
    vi.stubEnv('WHATSAPP_FORWARDING_SECRET', FORWARD_SECRET)
    expect(resolveWhatsAppForwarder()).toEqual({
      status: 'ready',
      forwarder: { url: FORWARD_URL, secret: FORWARD_SECRET },
    })
  })

  it('allows plain HTTP only for a localhost n8n during development', () => {
    vi.stubEnv('WHATSAPP_FORWARDING_URL', 'http://localhost:5678/webhook/whatsapp')
    vi.stubEnv('WHATSAPP_FORWARDING_SECRET', FORWARD_SECRET)
    expect(resolveWhatsAppForwarder().status).toBe('ready')
  })

  it('is misconfigured for a non-localhost HTTP URL', () => {
    vi.stubEnv('WHATSAPP_FORWARDING_URL', 'http://automation.example.com/webhook/whatsapp')
    vi.stubEnv('WHATSAPP_FORWARDING_SECRET', FORWARD_SECRET)
    expect(resolveWhatsAppForwarder()).toEqual({ status: 'misconfigured' })
  })

  it('is misconfigured for an invalid URL', () => {
    vi.stubEnv('WHATSAPP_FORWARDING_URL', 'not a url')
    vi.stubEnv('WHATSAPP_FORWARDING_SECRET', FORWARD_SECRET)
    expect(resolveWhatsAppForwarder()).toEqual({ status: 'misconfigured' })
  })

  it('is misconfigured when the secret is missing', () => {
    vi.stubEnv('WHATSAPP_FORWARDING_URL', FORWARD_URL)
    vi.stubEnv('WHATSAPP_FORWARDING_SECRET', '')
    expect(resolveWhatsAppForwarder()).toEqual({ status: 'misconfigured' })
  })

  it('is misconfigured when the secret is too short', () => {
    vi.stubEnv('WHATSAPP_FORWARDING_URL', FORWARD_URL)
    vi.stubEnv('WHATSAPP_FORWARDING_SECRET', 'x'.repeat(MIN_FORWARDING_SECRET_LENGTH - 1))
    expect(resolveWhatsAppForwarder()).toEqual({ status: 'misconfigured' })
  })
})

describe('buildForwardedEventBody', () => {
  it('serialises the normalised event with its dedupe key as the id', () => {
    const event = messageEvent()
    expect(JSON.parse(buildForwardedEventBody(event))).toEqual({
      source: 'whatsapp-cloud-api',
      version: 1,
      id: event.dedupeKey,
      type: 'message',
      field: 'messages',
      wabaId: 'WABA-SYNTHETIC',
      phoneNumberId: '1292519037277990',
      objectId: 'wamid.SYNTHETIC0001',
      status: null,
      timestamp: 1765000000,
      payload: event.payload,
    })
  })

  it('keeps a status transition distinguishable', () => {
    const delivered = messageEvent({ eventType: 'status', status: 'delivered' })
    const read = messageEvent({ eventType: 'status', status: 'read' })
    expect(JSON.parse(buildForwardedEventBody(delivered)).status).toBe('delivered')
    expect(JSON.parse(buildForwardedEventBody(read)).status).toBe('read')
  })
})

describe('forwardWhatsAppEvent', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('POSTs the signed event with its idempotency key', async () => {
    fetchMock.mockResolvedValue({ ok: true })
    const event = messageEvent()

    await expect(forwardWhatsAppEvent(event, { url: FORWARD_URL, secret: FORWARD_SECRET })).resolves.toBe(true)

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit & { headers: Record<string, string> }]
    expect(url).toBe(FORWARD_URL)
    expect(init.method).toBe('POST')
    expect(init.redirect).toBe('error')
    expect(init.headers['x-websellpro-event-id']).toBe(event.dedupeKey)
    expect(init.headers['x-websellpro-signature']).toBe(signForwardedEvent(init.body as string, FORWARD_SECRET))
    expect(JSON.parse(init.body as string)).toMatchObject({ id: event.dedupeKey, type: 'message' })
    expect(init.signal).toBeInstanceOf(AbortSignal)
  })

  it('returns false on a non-2xx answer', async () => {
    fetchMock.mockResolvedValue({ ok: false })
    await expect(forwardWhatsAppEvent(messageEvent(), { url: FORWARD_URL, secret: FORWARD_SECRET })).resolves.toBe(false)
  })

  it('returns false on a network error', async () => {
    fetchMock.mockRejectedValue(new Error('synthetic network failure'))
    await expect(forwardWhatsAppEvent(messageEvent(), { url: FORWARD_URL, secret: FORWARD_SECRET })).resolves.toBe(false)
  })

  it('returns false when the request times out', async () => {
    fetchMock.mockRejectedValue(new DOMException('The operation was aborted.', 'AbortError'))
    await expect(forwardWhatsAppEvent(messageEvent(), { url: FORWARD_URL, secret: FORWARD_SECRET })).resolves.toBe(false)
    expect(FORWARD_TIMEOUT_MS).toBeGreaterThan(0)
  })

  it('never puts the secret in the body or headers', async () => {
    fetchMock.mockResolvedValue({ ok: true })
    await forwardWhatsAppEvent(messageEvent(), { url: FORWARD_URL, secret: FORWARD_SECRET })
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit & { headers: Record<string, string> }]
    expect(JSON.stringify(init.headers)).not.toContain(FORWARD_SECRET)
    expect(init.body as string).not.toContain(FORWARD_SECRET)
  })
})
