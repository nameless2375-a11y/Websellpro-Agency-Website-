import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  publishContainer: vi.fn(),
  publishMedia: vi.fn(),
}))

vi.mock('@/lib/instagram/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/instagram/api')>()
  return { ...actual, publishContainer: mocks.publishContainer, publishMedia: mocks.publishMedia }
})

import { publishIdempotent } from './publishing'

const tokenStore = { load: async () => ({ encryptedToken: 'encrypted' }) }

function fakeQuery(handlers: Array<{ match: RegExp; rows: unknown[] }> = []) {
  const calls: Array<{ text: string; params?: unknown[] }> = []
  const query = async (text: string, params?: unknown[]) => {
    calls.push({ text, params })
    for (const handler of handlers) {
      if (handler.match.test(text)) return handler.rows as Record<string, unknown>[]
    }
    return [] as Record<string, unknown>[]
  }
  return { query, calls }
}

beforeEach(() => {
  mocks.publishContainer.mockReset()
  mocks.publishMedia.mockReset()
})

describe('publishIdempotent', () => {
  it('rejects a missing or short idempotency key', async () => {
    const { query } = fakeQuery()
    const outcome = await publishIdempotent({
      query,
      accountId: 'ig-1',
      tokenStore,
      idempotencyKey: 'short',
      body: { image_url: 'https://example.com/a.jpg' },
    })
    expect(outcome.status).toBe(400)
  })

  it('replays a published job instead of publishing twice', async () => {
    const { query } = fakeQuery([
      {
        match: /FROM instagram_publish_jobs/,
        rows: [{ stage: 'publish', container_id: 'c1', media_id: 'm1', status: 'published', error: null }],
      },
    ])
    const outcome = await publishIdempotent({
      query,
      accountId: 'ig-1',
      tokenStore,
      idempotencyKey: 'key-0000001',
      body: { creation_id: 'c1' },
    })
    expect(outcome.status).toBe(200)
    expect(outcome.payload).toMatchObject({ replayed: true, data: { id: 'm1' } })
    expect(mocks.publishMedia).not.toHaveBeenCalled()
  })

  it('refuses a failed job and a stage mismatch', async () => {
    const failed = fakeQuery([
      {
        match: /FROM instagram_publish_jobs/,
        rows: [{ stage: 'container', container_id: null, media_id: null, status: 'failed', error: 'bad image' }],
      },
    ])
    expect(
      (
        await publishIdempotent({
          query: failed.query,
          accountId: 'ig-1',
          tokenStore,
          idempotencyKey: 'key-0000001',
          body: { image_url: 'https://example.com/a.jpg' },
        })
      ).status,
    ).toBe(409)

    const mismatch = fakeQuery([
      {
        match: /FROM instagram_publish_jobs/,
        rows: [{ stage: 'publish', container_id: 'c1', media_id: null, status: 'pending', error: null }],
      },
    ])
    expect(
      (
        await publishIdempotent({
          query: mismatch.query,
          accountId: 'ig-1',
          tokenStore,
          idempotencyKey: 'key-0000001',
          body: { image_url: 'https://example.com/a.jpg' },
        })
      ).status,
    ).toBe(409)
  })

  it('returns 409 instead of acknowledging an in-progress publish', async () => {
    const { query } = fakeQuery([
      {
        match: /FROM instagram_publish_jobs/,
        rows: [{ stage: 'publish', container_id: 'container-1', media_id: null, status: 'pending', error: null }],
      },
    ])
    const outcome = await publishIdempotent({
      query,
      accountId: 'ig-1',
      tokenStore,
      idempotencyKey: 'key-0000001',
      body: { creation_id: 'container-1' },
    })
    expect(outcome.status).toBe(409)
    expect(outcome.payload).not.toMatchObject({ ok: true })
    expect(mocks.publishMedia).not.toHaveBeenCalled()
  })

  it('creates a container once and records its id', async () => {
    mocks.publishContainer.mockResolvedValue({ ok: true, data: { id: 'container-1' } })
    const { query, calls } = fakeQuery([
      { match: /INSERT INTO instagram_publish_jobs/, rows: [{ id: '7' }] },
      { match: /UPDATE instagram_publish_jobs/, rows: [] },
    ])

    const outcome = await publishIdempotent({
      query,
      accountId: 'ig-1',
      tokenStore,
      idempotencyKey: 'key-0000001',
      body: { image_url: 'https://example.com/a.jpg' },
    })

    expect(outcome).toMatchObject({ status: 200, payload: { ok: true, data: { id: 'container-1' } } })
    expect(mocks.publishContainer).toHaveBeenCalledTimes(1)
    const update = calls.find((call) => call.text.includes('UPDATE instagram_publish_jobs'))
    expect(update?.params).toContain('container-1')
  })

  it('records a Graph failure so it is never retried as a new post', async () => {
    mocks.publishContainer.mockResolvedValue({
      ok: false,
      reason: 'error',
      status: 400,
      message: 'bad image',
    })
    const { query, calls } = fakeQuery([
      { match: /INSERT INTO instagram_publish_jobs/, rows: [{ id: '7' }] },
      { match: /UPDATE instagram_publish_jobs/, rows: [] },
    ])

    const outcome = await publishIdempotent({
      query,
      accountId: 'ig-1',
      tokenStore,
      idempotencyKey: 'key-0000001',
      body: { image_url: 'https://example.com/a.jpg' },
    })

    expect(outcome.status).toBe(400)
    expect(outcome.payload).toMatchObject({ ok: false, error: 'bad image' })
    const update = calls.find((call) => call.text.includes('UPDATE instagram_publish_jobs'))
    expect(update?.text).toContain("status = 'failed'")
    expect(update?.params).toContain('bad image')
  })
})
