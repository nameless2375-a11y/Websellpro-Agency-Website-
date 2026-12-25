import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GET } from './route'

const ENV_KEYS = ['META_EVENTS_API_KEY', 'META_WHATSAPP_ACCESS_TOKEN']
const originalEnv = new Map(ENV_KEYS.map((key) => [key, process.env[key]]))
const fetchMock = vi.fn()

function request(key: string | null = 'read-key') {
  const headers: Record<string, string> = key ? { authorization: `Bearer ${key}` } : {}
  return new Request('http://localhost:3000/api/whatsapp/templates/123', { headers })
}

beforeEach(() => {
  for (const key of ENV_KEYS) delete process.env[key]
  Object.assign(process.env, {
    META_EVENTS_API_KEY: 'read-key',
    META_WHATSAPP_ACCESS_TOKEN: 'synthetic-token',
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

describe('GET /api/whatsapp/templates/[id]', () => {
  it('requires the read bearer key', async () => {
    expect((await GET(request(null), { params: Promise.resolve({ id: '123' }) })).status).toBe(401)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('returns the current template status and components', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ id: '123', status: 'APPROVED', name: 'order_update', components: [] }),
    })
    const response = await GET(request(), { params: Promise.resolve({ id: '123' }) })
    expect(response.status).toBe(200)
    expect((await response.json()).status).toBe('APPROVED')
    const [url] = fetchMock.mock.calls[0]
    expect(url).toContain('https://graph.facebook.com/v27.0/123?')
    expect(url).toContain('fields=')
    expect(url).toContain('status')
  })

  it('returns rejection state and reason without treating it as approved', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ id: '123', status: 'REJECTED', rejected_reason: 'INVALID_FORMAT' }),
    })
    const response = await GET(request(), { params: Promise.resolve({ id: '123' }) })
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ status: 'REJECTED', rejected_reason: 'INVALID_FORMAT' })
  })

  it('rejects an invalid template id before calling Meta', async () => {
    expect((await GET(request(), { params: Promise.resolve({ id: '../secret' }) })).status).toBe(400)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
