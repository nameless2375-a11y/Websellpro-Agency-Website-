import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
const mocks = vi.hoisted(() => ({ query: vi.fn() }))
vi.mock('@neondatabase/serverless', () => ({ neon: () => ({ query: mocks.query }) }))
import { POST } from './route'
import { createRateLimitTestStore, type RateLimitTestStore } from '@/lib/meta/rate-limit.test-support'

const ENV_KEYS = [
  'META_WHATSAPP_ACCESS_TOKEN',
  'META_WHATSAPP_PHONE_NUMBER_ID',
  'META_OUTBOUND_API_KEY',
  'WHATSAPP_ALLOW_OUTBOUND',
  'DATABASE_URL',
]
const originalEnv = new Map(ENV_KEYS.map((key) => [key, process.env[key]]))
let rateStore: RateLimitTestStore

function setEnv(env: Record<string, string>) {
  for (const key of ENV_KEYS) delete process.env[key]
  Object.assign(process.env, env)
}

function restoreEnv() {
  for (const key of ENV_KEYS) {
    const value = originalEnv.get(key)
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
}

const fetchMock = vi.fn()

beforeEach(() => {
  setEnv({
    META_WHATSAPP_ACCESS_TOKEN: 'synthetic-access-token',
    META_WHATSAPP_PHONE_NUMBER_ID: '1292519037277990',
    META_OUTBOUND_API_KEY: 'synthetic-outbound-key',
    WHATSAPP_ALLOW_OUTBOUND: 'true',
    DATABASE_URL: 'postgresql://synthetic:synthetic@example.invalid/db',
  })
  rateStore = createRateLimitTestStore()
  mocks.query.mockReset()
  mocks.query.mockImplementation(rateStore.query)
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  restoreEnv()
  vi.unstubAllGlobals()
})

function post(body: Record<string, unknown>, key: string | null = 'synthetic-outbound-key') {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (key !== null) headers.authorization = `Bearer ${key}`
  return new Request('http://localhost:3000/api/whatsapp/send', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  })
}

describe('POST /api/whatsapp/send caller authentication', () => {
  it('rejects a request without the outbound credential', async () => {
    const response = await POST(post({ to: '919000000000', text: 'Hello' }, null))
    expect(response.status).toBe(401)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('rejects a wrong outbound credential', async () => {
    const response = await POST(post({ to: '919000000000', text: 'Hello' }, 'wrong'))
    expect(response.status).toBe(401)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('fails closed when META_OUTBOUND_API_KEY is not configured', async () => {
    delete process.env.META_OUTBOUND_API_KEY
    const response = await POST(post({ to: '919000000000', text: 'Hello' }))
    expect(response.status).toBe(503)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('does not accept the credential as a query parameter', async () => {
    const response = await POST(
      new Request(
        'http://localhost:3000/api/whatsapp/send?api_key=synthetic-outbound-key',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ to: '919000000000', text: 'Hello' }),
        },
      ),
    )
    expect(response.status).toBe(401)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('POST /api/whatsapp/send', () => {
  it('sends a text message via the Graph API when configured', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200 })

    const response = await POST(post({ to: '919000000000', text: 'Hello from WebSellPro' }))
    expect(response.status).toBe(200)
    const json = await response.json()
    expect(json.ok).toBe(true)

    const [url, init] = fetchMock.mock.calls[0] as [string, { headers: Record<string, string>; body: string }]
    expect(url).toBe('https://graph.facebook.com/v27.0/1292519037277990/messages')
    expect(init.headers.Authorization).toBe('Bearer synthetic-access-token')
    const payload = JSON.parse(init.body)
    expect(payload.messaging_product).toBe('whatsapp')
    expect(payload.to).toBe('919000000000')
    expect(payload.text.body).toBe('Hello from WebSellPro')
  })

  it('returns 503 when outbound credentials are not configured', async () => {
    delete process.env.META_WHATSAPP_ACCESS_TOKEN
    const response = await POST(post({ to: '919000000000', text: 'Hello' }))
    expect(response.status).toBe(503)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('rejects an invalid recipient', async () => {
    const response = await POST(post({ to: '123', text: 'Hello' }))
    expect(response.status).toBe(400)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('rejects an oversized message', async () => {
    const response = await POST(post({ to: '919000000000', text: 'x'.repeat(5000) }))
    expect(response.status).toBe(400)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('returns 502 when the upstream fails', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500 })
    const response = await POST(post({ to: '919000000000', text: 'Hello' }))
    expect(response.status).toBe(502)
  })

  it('returns 503 when the upstream is unreachable', async () => {
    fetchMock.mockRejectedValue(new Error('network failure'))
    const response = await POST(post({ to: '919000000000', text: 'Hello' }))
    expect(response.status).toBe(503)
  })

  it.each([
    ['missing', undefined],
    ['false', 'false'],
    ['empty', ''],
    ['invalid value', 'yes'],
    ['uppercase TRUE', 'TRUE'],
  ])('kill switch disabled (%s) blocks sending even when authenticated and configured', async (_label, value) => {
    if (value === undefined) delete process.env.WHATSAPP_ALLOW_OUTBOUND
    else process.env.WHATSAPP_ALLOW_OUTBOUND = value
    fetchMock.mockResolvedValue({ ok: true, status: 200 })

    const response = await POST(post({ to: '919000000000', text: 'Hello' }))
    expect(response.status).toBe(403)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('unauthenticated request is rejected before the kill switch matters', async () => {
    delete process.env.WHATSAPP_ALLOW_OUTBOUND
    const response = await POST(post({ to: '919000000000', text: 'Hello' }, null))
    expect(response.status).toBe(401)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('kill switch takes precedence over missing provider credentials', async () => {
    delete process.env.WHATSAPP_ALLOW_OUTBOUND
    delete process.env.META_WHATSAPP_ACCESS_TOKEN
    const response = await POST(post({ to: '919000000000', text: 'Hello' }))
    expect(response.status).toBe(403)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('sends an approved template after re-checking its current status', async () => {
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          id: '123',
          name: 'order_update',
          language: 'en_US',
          status: 'APPROVED',
          parameter_format: 'POSITIONAL',
          components: [{ type: 'BODY', text: 'Order {{1}} is {{2}}' }],
        }),
      })
      .mockResolvedValueOnce({ ok: true, status: 200 })

    const response = await POST(post({
      to: '919000000000',
      type: 'template',
      templateId: '123',
      components: [{
        type: 'body',
        parameters: [{ type: 'text', text: 'A-42' }, { type: 'text', text: 'shipped' }],
      }],
    }))
    expect(response.status).toBe(200)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[0][0]).toContain('https://graph.facebook.com/v27.0/123?')
    const [url, init] = fetchMock.mock.calls[1]
    expect(url).toBe('https://graph.facebook.com/v27.0/1292519037277990/messages')
    expect(JSON.parse(init.body)).toMatchObject({
      type: 'template',
      template: {
        name: 'order_update',
        language: { code: 'en_US' },
        components: [{
          type: 'body',
          parameters: [{ type: 'text', text: 'A-42' }, { type: 'text', text: 'shipped' }],
        }],
      },
    })
  })

  it.each(['PENDING', 'REJECTED', 'PAUSED', 'DISABLED'])('blocks a %s template before sending', async (status) => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        id: '123', name: 'order_update', language: 'en_US', status,
        rejected_reason: status === 'REJECTED' ? 'INVALID_FORMAT' : undefined,
        components: [{ type: 'BODY', text: 'Static body' }],
      }),
    })
    const response = await POST(post({ to: '919000000000', type: 'template', templateId: '123' }))
    expect(response.status).toBe(409)
    expect(await response.json()).toMatchObject({ ok: false, templateStatus: status })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('rejects invalid template parameters before sending', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        id: '123', name: 'order_update', language: 'en_US', status: 'APPROVED',
        parameter_format: 'POSITIONAL', components: [{ type: 'BODY', text: 'Order {{1}}' }],
      }),
    })
    const response = await POST(post({
      to: '919000000000', type: 'template', templateId: '123', components: [],
    }))
    expect(response.status).toBe(400)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('never logs the access token', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    fetchMock.mockRejectedValue(new Error(`failure with synthetic-access-token`))

    await POST(post({ to: '919000000000', text: 'Hello' }))

    const output = spy.mock.calls.map((call) => JSON.stringify(call)).join('\n')
    expect(output).not.toContain('synthetic-access-token')
    spy.mockRestore()
  })

  it('rate-limits repeated send attempts from one IP through the shared limiter', async () => {
    for (let i = 0; i < 30; i += 1) {
      expect((await POST(post({ to: '919000000000', text: 'Hello' }, null))).status).toBe(401)
    }
    expect((await POST(post({ to: '919000000000', text: 'Hello' }, null))).status).toBe(429)
  })

  it('fails closed with 503 when the shared rate-limit store fails', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    mocks.query.mockRejectedValue(new Error('shared store down'))
    const response = await POST(post({ to: '919000000000', text: 'Hello' }))
    expect(response.status).toBe(503)
    expect(fetchMock).not.toHaveBeenCalled()
    spy.mockRestore()
  })
})
