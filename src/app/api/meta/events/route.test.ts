import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'

const queryMock = vi.fn()

vi.mock('@neondatabase/serverless', () => ({
  neon: () => ({ query: queryMock }),
}))

import { buildEventsQuery, parseLimit, parseSince } from '@/lib/meta/events-query'
import { GET } from './route'

const ENV_KEYS = ['META_EVENTS_API_KEY', 'DATABASE_URL']
const originalEnv = new Map(ENV_KEYS.map((key) => [key, process.env[key]]))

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

beforeEach(() => {
  queryMock.mockReset()
  setEnv({
    META_EVENTS_API_KEY: 'synthetic-events-api-key',
    DATABASE_URL: 'postgresql://synthetic:synthetic@example.invalid/websellpro',
  })
})

afterEach(() => {
  restoreEnv()
  vi.resetModules()
})

async function get(url: string, token = 'synthetic-events-api-key') {
  const request = new Request(url, { headers: { authorization: `Bearer ${token}` } })
  return GET(request)
}

/** Column names declared by CREATE TABLE in the real migration files. */
function migrationColumns(table: string): Set<string> {
  const dir = path.resolve(import.meta.dirname, '../../../../../db/migrations')
  const columns = new Set<string>()
  for (const file of readdirSync(dir).filter((name) => name.endsWith('.sql'))) {
    const sql = readFileSync(path.join(dir, file), 'utf8')
    const blocks = sql.matchAll(/CREATE TABLE IF NOT EXISTS\s+([a-z_]+)\s*\(([\s\S]*?)\n\);/gi)
    for (const block of blocks) {
      if (block[1] !== table) continue
      for (const line of block[2].split('\n')) {
        const match = /^\s{2}([a-z_]+)\s+[a-z]/i.exec(line)
        if (match) columns.add(match[1])
      }
    }
  }
  return columns
}

function selectedColumns(platform: 'whatsapp' | 'instagram'): string[] {
  const { text } = buildEventsQuery(platform, null, 50)
  return text
    .slice(text.indexOf('SELECT ') + 'SELECT '.length, text.indexOf(' FROM '))
    .split(',')
    .map((column) => column.trim())
}

describe('buildEventsQuery', () => {
  it('selects only whatsapp_events columns and orders correctly', () => {
    const { text, params } = buildEventsQuery('whatsapp', null, 50)
    expect(text).toBe(
      'SELECT id, dedupe_key, event_type, field, waba_id, phone_number_id, object_id, status, provider_timestamp, payload, received_at FROM whatsapp_events ORDER BY received_at DESC LIMIT $1',
    )
    expect(params).toEqual([50])
    expect(text).not.toContain('account_id')
    expect(text).not.toContain('AND ORDER BY')
  })

  it('selects only instagram_events columns', () => {
    const { text } = buildEventsQuery('instagram', null, 50)
    expect(text).toContain('account_id')
    expect(text).toContain('FROM instagram_events')
    expect(text).not.toContain('waba_id')
    expect(text).not.toContain('phone_number_id')
  })

  it('applies an optional since filter as a bound parameter', () => {
    const { text, params } = buildEventsQuery('whatsapp', '2026-12-01T00:00:00.000Z', 10)
    expect(text).toBe(
      'SELECT id, dedupe_key, event_type, field, waba_id, phone_number_id, object_id, status, provider_timestamp, payload, received_at FROM whatsapp_events WHERE received_at > $1 ORDER BY received_at DESC LIMIT $2',
    )
    expect(params).toEqual(['2026-12-01T00:00:00.000Z', 10])
  })

  it.each(['whatsapp', 'instagram'] as const)(
    'references only columns that exist in the %s schema',
    (platform) => {
      const table = platform === 'whatsapp' ? 'whatsapp_events' : 'instagram_events'
      const columns = migrationColumns(table)
      expect(columns.size).toBeGreaterThan(5)
      for (const column of selectedColumns(platform)) {
        expect(columns.has(column), `${table} has no column ${column}`).toBe(true)
      }
    },
  )
})

describe('parseSince / parseLimit', () => {
  it('accepts an ISO timestamp and normalises it', () => {
    expect(parseSince('2026-12-01T10:00:00+05:30')).toEqual({
      ok: true,
      value: '2026-12-01T04:30:00.000Z',
    })
  })

  it('treats an absent since as no filter', () => {
    expect(parseSince(null)).toEqual({ ok: true, value: null })
  })

  it.each(['not-a-date', '2026-13-45', ''])('rejects an invalid since value %s', (value) => {
    if (value === '') expect(parseSince(value)).toEqual({ ok: true, value: null })
    else expect(parseSince(value)).toEqual({ ok: false })
  })

  it.each([
    [null, 50],
    ['10', 10],
    ['0', 1],
    ['-5', 1],
    ['1000', 500],
    ['abc', 50],
    ['12.9', 12],
  ])('parses limit %s as %s', (input, expected) => {
    expect(parseLimit(input)).toBe(expected)
  })
})

describe('GET /api/meta/events', () => {
  it('returns 401 without a bearer token', async () => {
    const response = await GET(new Request('http://localhost:3000/api/meta/events?platform=whatsapp'))
    expect(response.status).toBe(401)
  })

  it('returns 401 with a wrong token', async () => {
    const response = await get('http://localhost:3000/api/meta/events?platform=whatsapp', 'wrong-token')
    expect(response.status).toBe(401)
  })

  it('returns 400 with an invalid platform (auth first)', async () => {
    const response = await get('http://localhost:3000/api/meta/events?platform=invalid')
    expect(response.status).toBe(400)
  })

  it('returns 400 for an invalid since value', async () => {
    const response = await get('http://localhost:3000/api/meta/events?platform=whatsapp&since=not-a-date')
    expect(response.status).toBe(400)
    expect(queryMock).not.toHaveBeenCalled()
  })

  it('queries whatsapp_events and returns the documented shape', async () => {
    queryMock.mockResolvedValue([
      { id: '1', dedupe_key: 'abc', event_type: 'message', field: 'messages', object_id: 'wamid.1' },
    ])

    const response = await get('http://localhost:3000/api/meta/events?platform=whatsapp')
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ platform: 'whatsapp', count: 1 })

    const [sqlText, params] = queryMock.mock.calls[0] as [string, unknown[]]
    expect(sqlText).toContain('FROM whatsapp_events')
    expect(sqlText).not.toContain('account_id')
    expect(sqlText).not.toContain('AND ORDER BY')
    expect(params).toEqual([50])
  })

  it('queries instagram_events for instagram', async () => {
    queryMock.mockResolvedValue([])
    const response = await get('http://localhost:3000/api/meta/events?platform=instagram')
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ platform: 'instagram', count: 0, events: [] })
    const [sqlText] = queryMock.mock.calls[0] as [string, unknown[]]
    expect(sqlText).toContain('FROM instagram_events')
    expect(sqlText).toContain('account_id')
  })

  it('passes since and a clamped limit as parameters', async () => {
    queryMock.mockResolvedValue([])
    await get('http://localhost:3000/api/meta/events?platform=whatsapp&since=2026-12-01T00:00:00.000Z&limit=1000')
    const [sqlText, params] = queryMock.mock.calls[0] as [string, unknown[]]
    expect(sqlText).toContain('received_at > $1')
    expect(params).toEqual(['2026-12-01T00:00:00.000Z', 500])
  })

  it('returns 503 when the database query fails', async () => {
    queryMock.mockRejectedValue(new Error('connection refused'))
    const response = await get('http://localhost:3000/api/meta/events?platform=whatsapp')
    expect(response.status).toBe(503)
  })

  it('returns 503 when META_EVENTS_API_KEY is not configured', async () => {
    delete process.env.META_EVENTS_API_KEY
    const response = await get('http://localhost:3000/api/meta/events?platform=whatsapp')
    expect(response.status).toBe(503)
  })

  it('returns 503 when DATABASE_URL is not configured', async () => {
    delete process.env.DATABASE_URL
    const response = await get('http://localhost:3000/api/meta/events?platform=whatsapp')
    expect(response.status).toBe(503)
  })
})
