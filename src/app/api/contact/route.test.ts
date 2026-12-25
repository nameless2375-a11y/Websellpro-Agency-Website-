import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
const mocks = vi.hoisted(() => ({ query: vi.fn() }))
vi.mock('@neondatabase/serverless', () => ({ neon: () => ({ query: mocks.query }) }))
import { POST } from './route'
import { CONSENT_VERSION } from '@/lib/enquiry'
import { createRateLimitTestStore, type RateLimitTestStore } from '@/lib/meta/rate-limit.test-support'

const OLD_SECRET = 'old-secret-for-route-tests'
const NEW_SECRET = 'new-secret-for-route-tests'
const WEBHOOK_URL = 'https://script.example.test/exec'
const TEST_DB_URL = 'postgresql://synthetic:synthetic@example.invalid/db'
const ENV_KEYS = ['CONTACT_WEBHOOK_URL', 'CONTACT_WEBHOOK_SECRET', 'CONTACT_WEBHOOK_SECRET_NEW', 'DATABASE_URL'] as const
const originalEnv = new Map(ENV_KEYS.map((key) => [key, process.env[key]]))
const mockFetch = vi.fn<typeof fetch>()
let rateStore: RateLimitTestStore
let caseNumber = 0

function restoreEnv() {
  for (const key of ENV_KEYS) {
    const value = originalEnv.get(key)
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
}

function setEnv(env: Partial<Record<(typeof ENV_KEYS)[number], string>>) {
  for (const key of ENV_KEYS) delete process.env[key]
  process.env.DATABASE_URL = TEST_DB_URL
  Object.assign(process.env, env)
}

function payload(overrides: Record<string, unknown> = {}) {
  caseNumber += 1
  const suffix = String(caseNumber).padStart(8, '0')
  return {
    submissionId: `WSP-TEST${suffix}`,
    name: 'Test Person',
    email: `test.person.${suffix}@example.com`,
    phone: '+91 98765 43210',
    company: 'Test Studio',
    category: 'Cafe or restaurant',
    service: 'New website',
    message: `Synthetic contact route test ${suffix}.`,
    consent: true,
    elapsedMs: 2_000,
    landingPage: '/contact',
    referrer: '',
    utmSource: '',
    utmMedium: '',
    utmCampaign: '',
    ...overrides,
  }
}

function request(body: Record<string, unknown>, ip = '192.0.2.1') {
  return new Request('http://localhost:3000/api/contact', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-forwarded-for': ip,
    },
    body: JSON.stringify(body),
  })
}

function upstream(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: vi.fn().mockResolvedValue(JSON.stringify(body)),
  } as unknown as Response
}

function upstreamBody() {
  const call = mockFetch.mock.calls[0]
  if (!call) throw new Error('Expected one upstream request')
  return JSON.parse(String(call[1]?.body)) as Record<string, unknown>
}

describe('POST /api/contact', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('fetch', mockFetch)
    rateStore = createRateLimitTestStore()
    mocks.query.mockReset()
    mocks.query.mockImplementation(rateStore.query)
    setEnv({ CONTACT_WEBHOOK_URL: WEBHOOK_URL, CONTACT_WEBHOOK_SECRET: OLD_SECRET })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    restoreEnv()
  })

  it('selects the new server secret and ignores a client-supplied secret', async () => {
    setEnv({
      CONTACT_WEBHOOK_URL: WEBHOOK_URL,
      CONTACT_WEBHOOK_SECRET: OLD_SECRET,
      CONTACT_WEBHOOK_SECRET_NEW: NEW_SECRET,
    })
    mockFetch.mockResolvedValueOnce(upstream({ ok: true, row: 2 }))
    const body = payload({ secret: 'client-controlled-secret' })

    const response = await POST(request(body))

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true, id: body.submissionId })
    expect(upstreamBody()).toMatchObject({
      secret: NEW_SECRET,
      submissionId: body.submissionId,
      name: 'Test Person',
      email: body.email,
      phone: '+919876543210',
      businessName: 'Test Studio',
      businessCategory: 'Cafe or restaurant',
      service: 'New website',
      message: body.message,
      landingPage: '/contact',
      consent: `Yes — ${CONSENT_VERSION}`,
      leadStatus: 'New',
      source: 'websellpro-agency-contact',
    })
    expect(JSON.stringify(upstreamBody())).not.toContain('client-controlled-secret')
  })

  it('falls back to the old server secret when the new secret is absent', async () => {
    mockFetch.mockResolvedValueOnce(upstream({ ok: true, row: 2 }))
    const body = payload()

    const response = await POST(request(body, '192.0.2.2'))

    expect(response.status).toBe(200)
    expect(upstreamBody().secret).toBe(OLD_SECRET)
  })

  it('falls back to the old server secret when the new secret is empty', async () => {
    setEnv({
      CONTACT_WEBHOOK_URL: WEBHOOK_URL,
      CONTACT_WEBHOOK_SECRET: OLD_SECRET,
      CONTACT_WEBHOOK_SECRET_NEW: '',
    })
    mockFetch.mockResolvedValueOnce(upstream({ ok: true, row: 2 }))
    const body = payload()

    const response = await POST(request(body, '192.0.2.3'))

    expect(response.status).toBe(200)
    expect(upstreamBody().secret).toBe(OLD_SECRET)
  })

  it('fails closed without sending when no server secret is configured', async () => {
    setEnv({ CONTACT_WEBHOOK_URL: WEBHOOK_URL })
    const body = payload()

    const response = await POST(request(body, '192.0.2.3'))

    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({ error: 'unconfigured' })
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it.each([
    ['category', { category: 'Invalid category' }],
    ['service', { service: 'Invalid service' }],
  ])('rejects an invalid %s before calling the webhook', async (_field, override) => {
    const body = payload(override)

    const response = await POST(request(body, '192.0.2.4'))

    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'invalid' })
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('quietly drops a request without human fill time before calling the webhook', async () => {
    const body = payload({ elapsedMs: 100 })

    const response = await POST(request(body, '192.0.2.5'))

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true })
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('rejects a submission with no consent before calling the webhook', async () => {
    // consent: undefined is dropped by JSON.stringify, modelling an absent field.
    const body = payload({ consent: undefined })

    const response = await POST(request(body, '192.0.2.9'))

    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'invalid' })
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('rejects a non-boolean consent value before calling the webhook', async () => {
    const body = payload({ consent: 'Yes — privacy-2026-12-20' })

    const response = await POST(request(body, '192.0.2.10'))

    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'invalid' })
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('sends the canonical consent version string to the webhook', async () => {
    mockFetch.mockResolvedValueOnce(upstream({ ok: true, row: 2 }))
    const body = payload()

    const response = await POST(request(body, '192.0.2.11'))

    expect(response.status).toBe(200)
    // The route stamps the policy version the visitor agreed to; this must match
    // /privacy-policy and the Apps Script contract (see contact-intake-contract.test.ts).
    expect(upstreamBody().consent).toBe(`Yes — ${CONSENT_VERSION}`)
    expect(CONSENT_VERSION).toBe('privacy-2026-12-20')
  })

  it('accepts a confirmed sheet row 2', async () => {
    mockFetch.mockResolvedValueOnce(upstream({ ok: true, row: 2 }))
    const body = payload()

    const response = await POST(request(body, '192.0.2.6'))

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true, id: body.submissionId })
  })

  it('rejects a confirmed sheet row below row 2', async () => {
    mockFetch.mockResolvedValueOnce(upstream({ ok: true, row: 1 }))
    const body = payload()

    const response = await POST(request(body, '192.0.2.7'))

    expect(response.status).toBe(502)
    const json = await response.json()
    expect(json).toEqual({ error: 'delivery_failed', code: 'rejected_unrecognised' })
  })

  it.each([
    ['schema', { ok: false, error: 'schema' }],
    ['invalid', { ok: false, error: 'invalid' }],
    ['unauthorized', { ok: false, error: 'unauthorized' }],
  ])('returns 502 with code rejected_%s when Apps Script reports %s', async (_error, scriptReply) => {
    mockFetch.mockResolvedValueOnce(upstream(scriptReply, 200))
    const body = payload()

    const response = await POST(request(body, '192.0.2.8'))

    expect(response.status).toBe(502)
    const json = await response.json()
    expect(json).toEqual({ error: 'delivery_failed', code: `rejected_${_error}` })
    expect(mockFetch).toHaveBeenCalledTimes(1)
    // No secret, no PII, no upstream body leaks into the client-facing error.
    const bodyText = JSON.stringify(json)
    expect(bodyText).not.toContain(WEBHOOK_URL)
    expect(bodyText).not.toContain(body.name)
    expect(bodyText).not.toContain(body.email)
  })

  it('returns 429 when the shared limiter reports the IP over the limit', async () => {
    mocks.query.mockImplementation(async (text: string, params: unknown[] = []) => {
      if (String(text).includes('rate_limit_buckets')) {
        return [{ count: 21, window_end_ms: Date.now() + 60_000 }]
      }
      return rateStore.query(text, params)
    })
    const body = payload()
    const response = await POST(request(body, '192.0.2.20'))
    expect(response.status).toBe(429)
    expect(await response.json()).toEqual({ error: 'rate_limited' })
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('fails closed with 503 when the shared rate-limit store fails', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    mocks.query.mockRejectedValue(new Error('shared store down'))
    const body = payload()
    const response = await POST(request(body, '192.0.2.21'))
    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({ error: 'rate_limit_unavailable' })
    expect(mockFetch).not.toHaveBeenCalled()
    spy.mockRestore()
  })
})
