import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  publishContainer: vi.fn(),
  publishMedia: vi.fn(),
  sendMessage: vi.fn(),
  replyToComment: vi.fn(),
  getComments: vi.fn(),
  getProfile: vi.fn(),
  getMedia: vi.fn(),
  getAccountInsights: vi.fn(),
  getMediaInsights: vi.fn(),
}))

vi.mock('@neondatabase/serverless', () => ({ neon: () => ({ query: mocks.query }) }))
vi.mock('@/lib/instagram/api', () => ({
  publishContainer: mocks.publishContainer,
  publishMedia: mocks.publishMedia,
  sendMessage: mocks.sendMessage,
  replyToComment: mocks.replyToComment,
  getComments: mocks.getComments,
  getProfile: mocks.getProfile,
  getMedia: mocks.getMedia,
  getAccountInsights: mocks.getAccountInsights,
  getMediaInsights: mocks.getMediaInsights,
  ACCOUNT_INSIGHT_METRICS: ['reach'],
  MEDIA_INSIGHT_METRICS: ['likes'],
}))

import { POST as publish } from './publish/route'
import { POST as message } from './messages/route'
import { GET as comments, POST as reply } from './comments/route'
import { GET as profile } from './profile/route'
import { GET as media } from './media/route'
import { GET as insights } from './insights/route'
import { encrypt } from '@/lib/meta/crypto'

const ENCRYPTION_KEY = 'a'.repeat(64)
const OUTBOUND_KEY = 'synthetic-outbound-key'
const READ_KEY = 'synthetic-read-key'
const ENV_KEYS = [
  'DATABASE_URL',
  'META_ENCRYPTION_KEY',
  'META_OUTBOUND_API_KEY',
  'META_EVENTS_API_KEY',
  'INSTAGRAM_ALLOW_OUTBOUND',
  'INSTAGRAM_EXPECTED_USERNAME',
]
const originalEnv = new Map(ENV_KEYS.map((key) => [key, process.env[key]]))

function setEnv(overrides: Record<string, string | undefined> = {}) {
  const values: Record<string, string> = {
    DATABASE_URL: 'postgresql://synthetic:synthetic@example.invalid/db',
    META_ENCRYPTION_KEY: ENCRYPTION_KEY,
    META_OUTBOUND_API_KEY: OUTBOUND_KEY,
    META_EVENTS_API_KEY: READ_KEY,
    INSTAGRAM_ALLOW_OUTBOUND: 'true',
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

function jsonRequest(url: string, body: unknown, key: string | null = OUTBOUND_KEY) {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'idempotency-key': 'test-idempotency-key',
  }
  if (key !== null) headers.authorization = `Bearer ${key}`
  return new Request(url, { method: 'POST', headers, body: JSON.stringify(body) })
}

function getRequest(url: string, key: string | null = READ_KEY) {
  return new Request(url, key === null ? {} : { headers: { authorization: `Bearer ${key}` } })
}

beforeEach(() => {
  setEnv()
  const encrypted = encrypt('synthetic-access-token', ENCRYPTION_KEY)
  mocks.query.mockReset()
  mocks.query.mockImplementation(async (text: string) => {
    const sql = String(text)
    if (sql.includes('access_token_encrypted')) {
      return [{ instagram_account_id: 'ig-1', username: 'websellpro.si', access_token_encrypted: encrypted }]
    }
    if (sql.includes('FROM instagram_publish_jobs')) return []
    if (sql.includes('INSERT INTO instagram_publish_jobs')) return [{ id: '1' }]
    if (sql.includes('UPDATE instagram_publish_jobs')) return []
    return [{ instagram_account_id: 'ig-1', username: 'websellpro.si' }]
  })
  mocks.publishContainer.mockReset().mockResolvedValue({ ok: true, data: { id: 'container-1' } })
  mocks.publishMedia.mockReset().mockResolvedValue({ ok: true, data: { id: 'media-1' } })
  mocks.sendMessage.mockReset().mockResolvedValue({ ok: true, data: { id: 'message-1' } })
  mocks.replyToComment.mockReset().mockResolvedValue({ ok: true, data: { id: 'reply-1' } })
  mocks.getComments.mockReset().mockResolvedValue({ ok: true, data: { data: [] } })
  mocks.getProfile.mockReset().mockResolvedValue({ ok: true, data: { id: 'ig-1' } })
  mocks.getMedia.mockReset().mockResolvedValue({ ok: true, data: { data: [] } })
  mocks.getAccountInsights.mockReset().mockResolvedValue({ ok: true, data: { data: [] } })
  mocks.getMediaInsights.mockReset().mockResolvedValue({ ok: true, data: { data: [] } })
})

afterEach(() => {
  restoreEnv()
})

describe('POST /api/instagram/publish', () => {
  it('rejects a request without the outbound credential', async () => {
    const response = await publish(jsonRequest('http://localhost/api/instagram/publish', { image_url: 'https://x/y.jpg' }, null))
    expect(response.status).toBe(401)
    expect(mocks.publishContainer).not.toHaveBeenCalled()
  })

  it('rejects a wrong credential', async () => {
    const response = await publish(jsonRequest('http://localhost/api/instagram/publish', { image_url: 'https://x/y.jpg' }, 'wrong'))
    expect(response.status).toBe(401)
    expect(mocks.publishContainer).not.toHaveBeenCalled()
  })

  it('fails closed when the outbound key is not configured', async () => {
    setEnv({ META_OUTBOUND_API_KEY: undefined })
    const response = await publish(jsonRequest('http://localhost/api/instagram/publish', { image_url: 'https://x/y.jpg' }))
    expect(response.status).toBe(503)
    expect(mocks.publishContainer).not.toHaveBeenCalled()
  })

  it('reaches the operation when authorized', async () => {
    const response = await publish(jsonRequest('http://localhost/api/instagram/publish', { image_url: 'https://x/y.jpg', caption: 'Hi' }))
    expect(response.status).toBe(200)
    expect(mocks.publishContainer).toHaveBeenCalledWith(expect.anything(), 'ig-1', { image_url: 'https://x/y.jpg', caption: 'Hi' })
  })

  it('rejects an invalid JSON body even when authorized', async () => {
    const request = new Request('http://localhost/api/instagram/publish', {
      method: 'POST',
      headers: { authorization: `Bearer ${OUTBOUND_KEY}`, 'content-type': 'application/json' },
      body: '{not json',
    })
    const response = await publish(request)
    expect(response.status).toBe(400)
    expect(mocks.publishContainer).not.toHaveBeenCalled()
  })

  it('requires an Idempotency-Key header', async () => {
    const request = new Request('http://localhost/api/instagram/publish', {
      method: 'POST',
      headers: { authorization: `Bearer ${OUTBOUND_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({ image_url: 'https://x/y.jpg' }),
    })
    const response = await publish(request)
    expect(response.status).toBe(400)
    expect(mocks.publishContainer).not.toHaveBeenCalled()
  })

  it('refuses to publish until the founder enables outbound', async () => {
    setEnv({ INSTAGRAM_ALLOW_OUTBOUND: 'false' })
    const response = await publish(jsonRequest('http://localhost/api/instagram/publish', { image_url: 'https://x/y.jpg' }))
    expect(response.status).toBe(403)
    expect(mocks.publishContainer).not.toHaveBeenCalled()
  })

  it('replays the stored container instead of publishing twice', async () => {
    mocks.query.mockImplementation(async (text: string) => {
      if (String(text).includes('FROM instagram_publish_jobs')) {
        return [{ stage: 'container', container_id: 'container-9', media_id: null, status: 'pending', error: null }]
      }
      return [{ instagram_account_id: 'ig-1', username: 'websellpro.si' }]
    })
    const response = await publish(jsonRequest('http://localhost/api/instagram/publish', { image_url: 'https://x/y.jpg' }))
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ replayed: true, data: { id: 'container-9' } })
    expect(mocks.publishContainer).not.toHaveBeenCalled()
  })
})

describe('POST /api/instagram/messages', () => {
  it('reaches the DM operation when authorized', async () => {
    const response = await message(jsonRequest('http://localhost/api/instagram/messages', { recipient_id: 'psid-1', message: 'Hello' }))
    expect(response.status).toBe(200)
    expect(mocks.sendMessage).toHaveBeenCalledWith(expect.anything(), 'ig-1', 'psid-1', 'Hello')
  })

  it('rejects an unauthenticated request', async () => {
    const response = await message(jsonRequest('http://localhost/api/instagram/messages', { recipient_id: 'psid-1', message: 'Hello' }, null))
    expect(response.status).toBe(401)
    expect(mocks.sendMessage).not.toHaveBeenCalled()
  })

  it('rejects an invalid body when authorized', async () => {
    const response = await message(jsonRequest('http://localhost/api/instagram/messages', { recipient_id: '', message: '' }))
    expect(response.status).toBe(400)
    expect(mocks.sendMessage).not.toHaveBeenCalled()
  })

  it("rejects text over Meta's 1000-byte message limit", async () => {
    // 600 characters, 1200 UTF-8 bytes: valid by character count, invalid for Meta.
    const response = await message(jsonRequest('http://localhost/api/instagram/messages', { recipient_id: 'psid-1', message: 'é'.repeat(600) }))
    expect(response.status).toBe(400)
    expect(mocks.sendMessage).not.toHaveBeenCalled()
  })
})

describe('/api/instagram/comments', () => {
  it('reaches the reply operation when authorized', async () => {
    const response = await reply(jsonRequest('http://localhost/api/instagram/comments', { comment_id: 'c-1', message: 'Thanks!' }))
    expect(response.status).toBe(200)
    expect(mocks.replyToComment).toHaveBeenCalledWith(expect.anything(), 'ig-1', 'c-1', 'Thanks!')
  })

  it('rejects an unauthenticated reply', async () => {
    const response = await reply(jsonRequest('http://localhost/api/instagram/comments', { comment_id: 'c-1', message: 'Thanks!' }, null))
    expect(response.status).toBe(401)
    expect(mocks.replyToComment).not.toHaveBeenCalled()
  })

  it('rejects a read without the read credential', async () => {
    const response = await comments(getRequest('http://localhost/api/instagram/comments?media_id=media-1', null))
    expect(response.status).toBe(401)
    expect(mocks.getComments).not.toHaveBeenCalled()
  })

  it('fails a read closed when the read key is not configured', async () => {
    setEnv({ META_EVENTS_API_KEY: undefined })
    const response = await comments(getRequest('http://localhost/api/instagram/comments?media_id=media-1'))
    expect(response.status).toBe(503)
    expect(mocks.getComments).not.toHaveBeenCalled()
  })

  it('reaches the comments read when authorized', async () => {
    const response = await comments(getRequest('http://localhost/api/instagram/comments?media_id=media-1'))
    expect(response.status).toBe(200)
    expect(mocks.getComments).toHaveBeenCalledWith(expect.anything(), 'ig-1', 'media-1')
  })

  it('requires media_id for GET', async () => {
    const response = await comments(getRequest('http://localhost/api/instagram/comments'))
    expect(response.status).toBe(400)
    expect(mocks.getComments).not.toHaveBeenCalled()
  })
})

describe('Instagram read routes', () => {
  const routes: Array<[string, (key: string | null) => Promise<Response>]> = [
    ['profile', (key) => profile(getRequest('http://localhost/api/instagram/profile', key))],
    ['media', (key) => media(getRequest('http://localhost/api/instagram/media', key))],
    ['insights', (key) => insights(getRequest('http://localhost/api/instagram/insights', key))],
  ]

  it.each(routes)('%s rejects a request without the read credential', async (_label, call) => {
    expect((await call(null)).status).toBe(401)
  })

  it.each(routes)('%s reaches the API when authorized', async (_label, call) => {
    expect((await call(READ_KEY)).status).toBe(200)
  })

  it('rejects a non-numeric media limit before calling Graph', async () => {
    const response = await media(getRequest('http://localhost/api/instagram/media?limit=not-a-number'))
    expect(response.status).toBe(400)
    expect(mocks.getMedia).not.toHaveBeenCalled()
  })

  it('passes a validated account-insight date range to Graph', async () => {
    const response = await insights(getRequest('http://localhost/api/instagram/insights?since=100&until=200'))
    expect(response.status).toBe(200)
    expect(mocks.getAccountInsights).toHaveBeenCalledWith(
      expect.anything(),
      'ig-1',
      expect.anything(),
      { since: 100, until: 200 },
    )
  })

  it.each(['since=abc', 'since=200&until=100', 'until=abc', 'since=-1'])(
    'rejects an invalid insight date range (%s)',
    async (query) => {
      const response = await insights(getRequest(`http://localhost/api/instagram/insights?${query}`))
      expect(response.status).toBe(400)
      expect(mocks.getAccountInsights).not.toHaveBeenCalled()
    },
  )
})
