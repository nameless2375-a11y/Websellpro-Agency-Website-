import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GET } from './route'

const ENV_KEYS = ['META_EVENTS_API_KEY', 'META_WHATSAPP_ACCESS_TOKEN', 'META_WHATSAPP_BUSINESS_ACCOUNT_ID']
const originalEnv = new Map(ENV_KEYS.map((key) => [key, process.env[key]]))
const fetchMock = vi.fn()

function setEnv(env: Record<string, string>) {
  for (const key of ENV_KEYS) delete process.env[key]
  Object.assign(process.env, env)
}

function get(path = '/api/whatsapp/templates', key: string | null = 'read-key') {
  const headers: Record<string, string> = key ? { authorization: `Bearer ${key}` } : {}
  return new Request(`http://localhost:3000${path}`, { headers })
}

beforeEach(() => {
  setEnv({
    META_EVENTS_API_KEY: 'read-key',
    META_WHATSAPP_ACCESS_TOKEN: 'synthetic-token',
    META_WHATSAPP_BUSINESS_ACCOUNT_ID: '987654321',
  })
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  for (const key of ENV_KEYS) {
    const value = originalEnv.get(key)
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
  vi.unstubAllGlobals()
})

describe('GET /api/whatsapp/templates', () => {
  it('requires the read bearer key', async () => {
    expect((await GET(get(undefined, null))).status).toBe(401)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('fails closed when the WABA id is not configured', async () => {
    delete process.env.META_WHATSAPP_BUSINESS_ACCOUNT_ID
    expect((await GET(get())).status).toBe(503)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('lists templates with bounded pagination and no outbound switch', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ data: [{ id: '123', name: 'order_update', status: 'APPROVED' }], paging: { next: 'next-cursor' } }),
    })
    const response = await GET(get('/api/whatsapp/templates?limit=10&after=cursor-1'))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      data: [{ id: '123', name: 'order_update', status: 'APPROVED' }],
      paging: { next: 'next-cursor' },
    })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toContain('https://graph.facebook.com/v27.0/987654321/message_templates?')
    expect(url).toContain('limit=10')
    expect(url).toContain('after=cursor-1')
    expect(url).toContain('fields=')
    expect(init.headers.Authorization).toBe('Bearer synthetic-token')
  })

  it('rejects an invalid limit before calling Meta', async () => {
    expect((await GET(get('/api/whatsapp/templates?limit=0'))).status).toBe(400)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('maps an upstream rejection to 502', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 403 })
    expect((await GET(get())).status).toBe(502)
  })
})
