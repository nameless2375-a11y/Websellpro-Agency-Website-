import { createHmac } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const queryMock = vi.fn()
vi.mock('@neondatabase/serverless', () => ({ neon: () => ({ query: queryMock }) }))

import { GET, POST } from './route'

const ENV_KEYS = [
  'INSTAGRAM_VERIFY_TOKEN',
  'INSTAGRAM_APP_SECRET',
  'DATABASE_URL',
  'INSTAGRAM_EXPECTED_USERNAME',
]
const originalEnv = new Map(ENV_KEYS.map((key) => [key, process.env[key]]))
const VERIFY = 'synthetic-verify-token'
const APP_SECRET = 'synthetic-app-secret'

function setEnv(overrides: Record<string, string | undefined> = {}) {
  const values: Record<string, string> = {
    INSTAGRAM_VERIFY_TOKEN: VERIFY,
    INSTAGRAM_APP_SECRET: APP_SECRET,
    DATABASE_URL: 'postgresql://synthetic:synthetic@example.invalid/db',
    INSTAGRAM_EXPECTED_USERNAME: 'websellpro.si',
  }
  for (const key of ENV_KEYS) {
    const value = key in overrides ? overrides[key] : values[key]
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

function handshake(params: Record<string, string | undefined>) {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) if (value !== undefined) search.set(key, value)
  return GET(new Request(`http://localhost/api/webhooks/instagram?${search.toString()}`))
}

const valid = {
  'hub.mode': 'subscribe',
  'hub.verify_token': VERIFY,
  'hub.challenge': 'challenge-value',
}

beforeEach(() => {
  setEnv()
  queryMock.mockReset()
})

afterEach(() => {
  restoreEnv()
})

describe('GET /api/webhooks/instagram verification handshake', () => {
  it('echoes the challenge for the correct token', async () => {
    const response = await handshake(valid)
    expect(response.status).toBe(200)
    expect(await response.text()).toBe('challenge-value')
  })

  it('rejects a wrong token of the same length', async () => {
    const response = await handshake({ ...valid, 'hub.verify_token': 'x'.repeat(VERIFY.length) })
    expect(response.status).toBe(403)
  })

  it('rejects a wrong token of a different length without throwing', async () => {
    const response = await handshake({ ...valid, 'hub.verify_token': 'short' })
    expect(response.status).toBe(403)
  })

  it('rejects a very long token', async () => {
    const response = await handshake({ ...valid, 'hub.verify_token': 'x'.repeat(10_000) })
    expect(response.status).toBe(403)
  })

  it('rejects a missing token', async () => {
    const response = await handshake({ ...valid, 'hub.verify_token': undefined })
    expect(response.status).toBe(403)
  })

  it('rejects an empty token', async () => {
    const response = await handshake({ ...valid, 'hub.verify_token': '' })
    expect(response.status).toBe(403)
  })

  it('rejects when the verify token is not configured', async () => {
    setEnv({ INSTAGRAM_VERIFY_TOKEN: undefined })
    const response = await handshake(valid)
    expect(response.status).toBe(403)
  })

  it('rejects a wrong mode', async () => {
    const response = await handshake({ ...valid, 'hub.mode': 'unsubscribe' })
    expect(response.status).toBe(403)
  })

  it('rejects a missing challenge', async () => {
    const response = await handshake({ ...valid, 'hub.challenge': undefined })
    expect(response.status).toBe(403)
  })

  it('answers a malformed request with 403, not an exception', async () => {
    const response = await GET(new Request('http://localhost/api/webhooks/instagram'))
    expect(response.status).toBe(403)
  })
})

describe('POST /api/webhooks/instagram signature', () => {
  it('rejects an unsigned delivery', async () => {
    const response = await POST(
      new Request('http://localhost/api/webhooks/instagram', {
        method: 'POST',
        body: JSON.stringify({ object: 'instagram', entry: [] }),
      }),
    )
    expect(response.status).toBe(403)
  })

  it('fails closed when the app secret is not configured', async () => {
    setEnv({ INSTAGRAM_APP_SECRET: undefined })
    const response = await POST(
      new Request('http://localhost/api/webhooks/instagram', {
        method: 'POST',
        body: JSON.stringify({ object: 'instagram', entry: [] }),
      }),
    )
    expect(response.status).toBe(503)
  })
})

describe('POST /api/webhooks/instagram account binding', () => {
  const BOUND_ACCOUNT_ID = '17841234567890123'
  const TOKEN_ROW = { instagram_account_id: BOUND_ACCOUNT_ID, username: 'websellpro.si' }
  let queries: string[]

  beforeEach(() => {
    queries = []
    queryMock.mockImplementation(async (sql: string) => {
      queries.push(sql)
      if (sql.includes('FROM instagram_tokens')) return [TOKEN_ROW]
      if (sql.includes('INSERT INTO instagram_events')) return [{ id: 1 }]
      return []
    })
  })

  function payload(entryId: string | null = BOUND_ACCOUNT_ID) {
    return {
      object: 'instagram',
      entry: [
        {
          ...(entryId === null ? {} : { id: entryId }),
          changes: [
            {
              field: 'comments',
              value: {
                comment_id: 'comment.TEST0001',
                text: 'Synthetic comment',
                timestamp: '1765000000',
              },
            },
          ],
        },
      ],
    }
  }

  function postSigned(bodyPayload: unknown) {
    const body = JSON.stringify(bodyPayload)
    const signature = `sha256=${createHmac('sha256', APP_SECRET).update(body).digest('hex')}`
    return POST(
      new Request('http://localhost/api/webhooks/instagram', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-hub-signature-256': signature },
        body,
      }),
    )
  }

  const eventInserts = () =>
    queryMock.mock.calls.filter(([sql]) => String(sql).includes('INSERT INTO instagram_events'))
  const automationQueries = () =>
    queryMock.mock.calls.filter(([sql]) => String(sql).includes('instagram_automation'))

  it('accepts and stores an event for the bound account', async () => {
    const response = await postSigned(payload())
    expect(response.status).toBe(200)
    expect(eventInserts()).toHaveLength(1)
    expect(eventInserts()[0][1]).toContain(BOUND_ACCOUNT_ID)
  })

  it('rejects an event for another account before storage or automation', async () => {
    const response = await postSigned(payload('99999999999999999'))
    expect(response.status).toBe(403)
    expect(eventInserts()).toHaveLength(0)
    expect(automationQueries()).toHaveLength(0)
  })

  it('rejects a delivery with no account id', async () => {
    const response = await postSigned(payload(null))
    expect(response.status).toBe(403)
    expect(eventInserts()).toHaveLength(0)
    expect(automationQueries()).toHaveLength(0)
  })

  it('rejects a mixed delivery when any entry belongs to another account', async () => {
    const mixed = payload()
    mixed.entry.push({
      id: '99999999999999999',
      changes: [
        {
          field: 'comments',
          value: { comment_id: 'comment.OTHER0001', text: 'Other', timestamp: '1765000001' },
        },
      ],
    })
    const response = await postSigned(mixed)
    expect(response.status).toBe(403)
    expect(eventInserts()).toHaveLength(0)
    expect(automationQueries()).toHaveLength(0)
  })

  it('fails closed when INSTAGRAM_EXPECTED_USERNAME is not configured', async () => {
    setEnv({ INSTAGRAM_EXPECTED_USERNAME: undefined })
    const response = await postSigned(payload())
    expect(response.status).toBe(503)
    expect(eventInserts()).toHaveLength(0)
  })

  it('fails closed when no stored token matches the expected account', async () => {
    queryMock.mockImplementation(async (sql: string) => {
      queries.push(sql)
      if (sql.includes('FROM instagram_tokens')) {
        return [{ instagram_account_id: BOUND_ACCOUNT_ID, username: 'someone-else' }]
      }
      return []
    })
    const response = await postSigned(payload())
    expect(response.status).toBe(503)
    expect(eventInserts()).toHaveLength(0)
  })

  it('fails closed when the account binding lookup fails', async () => {
    queryMock.mockRejectedValue(new Error('synthetic db failure'))
    const response = await postSigned(payload())
    expect(response.status).toBe(503)
    expect(eventInserts()).toHaveLength(0)
  })
})
