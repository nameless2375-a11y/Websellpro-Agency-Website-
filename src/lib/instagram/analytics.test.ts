import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  getProfile: vi.fn(),
  getAccountInsights: vi.fn(),
  getMedia: vi.fn(),
  getMediaInsights: vi.fn(),
}))

vi.mock('@/lib/instagram/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/instagram/api')>()
  return {
    ...actual,
    getProfile: mocks.getProfile,
    getAccountInsights: mocks.getAccountInsights,
    getMedia: mocks.getMedia,
    getMediaInsights: mocks.getMediaInsights,
  }
})

import {
  buildAccountSnapshot,
  collectAnalytics,
  mediaInsightMetricsFor,
  parseDays,
  parseInsightMetrics,
  parseMediaPage,
  parseProfile,
  saveAccountSnapshot,
} from './analytics'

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
  mocks.getProfile.mockReset()
  mocks.getAccountInsights.mockReset()
  mocks.getMedia.mockReset()
  mocks.getMediaInsights.mockReset()
})

describe('parseInsightMetrics', () => {
  it('keeps an explicit zero as 0 and a missing metric absent', () => {
    const metrics = parseInsightMetrics({
      data: [
        { name: 'reach', total_value: { value: 0 } },
        { name: 'views', values: [{ value: '12' }] },
      ],
    })
    expect(metrics).toEqual({ reach: 0, views: 12 })
    expect(metrics.likes).toBeUndefined()
  })

  it('returns an empty map for a malformed payload', () => {
    expect(parseInsightMetrics(null)).toEqual({})
    expect(parseInsightMetrics({ data: 'nope' })).toEqual({})
  })
})

describe('parseProfile', () => {
  it('distinguishes a zero follower count from a missing field', () => {
    const profile = parseProfile({ username: 'websellpro.si', followers_count: 0 })
    expect(profile.username).toBe('websellpro.si')
    expect(profile.followersCount).toBe(0)
    expect(profile.followsCount).toBeNull()
    expect(profile.mediaCount).toBeNull()
  })
})

describe('parseMediaPage', () => {
  it('reads items and the cursor', () => {
    const page = parseMediaPage({
      data: [{ id: 'm1', media_type: 'VIDEO', media_product_type: 'REELS', like_count: 3 }],
      paging: { cursors: { after: 'cursor-1' } },
    })
    expect(page.items).toHaveLength(1)
    expect(page.items[0]).toMatchObject({ id: 'm1', mediaProductType: 'REELS', likeCount: 3 })
    expect(page.nextAfter).toBe('cursor-1')
  })

  it('falls back to the next URL cursor', () => {
    const page = parseMediaPage({
      data: [],
      paging: { next: 'https://graph.facebook.com/v27.0/ig/media?after=abc' },
    })
    expect(page.nextAfter).toBe('abc')
  })
})

describe('mediaInsightMetricsFor', () => {
  it('adds reel-only metrics only for reels', () => {
    expect(mediaInsightMetricsFor('REELS')).toContain('ig_reels_avg_watch_time')
    expect(mediaInsightMetricsFor('FEED')).not.toContain('ig_reels_avg_watch_time')
    expect(mediaInsightMetricsFor('STORY')).not.toContain('saved')
  })
})

describe('saveAccountSnapshot', () => {
  it('writes NULL for unavailable metrics and 0 for a real zero', async () => {
    const { query, calls } = fakeQuery()
    await saveAccountSnapshot(
      query,
      buildAccountSnapshot({
        accountId: 'ig-1',
        date: '2026-12-12',
        capturedAt: new Date('2026-12-12T10:00:00Z'),
        profile: parseProfile({ followers_count: 0 }),
        metrics: { reach: 0 },
      }),
    )
    expect(calls).toHaveLength(1)
    expect(calls[0].text).toContain('ON CONFLICT (account_id, snapshot_date)')
    const params = calls[0].params as unknown[]
    expect(params[3]).toBe(0) // followers_count is a real zero
    expect(params[6]).toBe(0) // reach is a real zero
    expect(params[7]).toBeNull() // views was not returned
  })
})

describe('parseDays', () => {
  it('clamps to 1..365 and defaults on garbage', () => {
    expect(parseDays(undefined)).toBe(30)
    expect(parseDays('7')).toBe(7)
    expect(parseDays('9999')).toBe(365)
    expect(parseDays('nope')).toBe(30)
  })
})

describe('collectAnalytics', () => {
  it('stores account and media snapshots and finishes a successful run', async () => {
    mocks.getProfile.mockResolvedValue({ ok: true, data: { username: 'websellpro.si', followers_count: 10 } })
    mocks.getAccountInsights.mockResolvedValue({ ok: true, data: { data: [{ name: 'reach', total_value: { value: 5 } }] } })
    mocks.getMedia.mockResolvedValue({
      ok: true,
      data: { data: [{ id: 'm1', media_product_type: 'REELS', like_count: 1 }], paging: {} },
    })
    mocks.getMediaInsights.mockResolvedValue({ ok: true, data: { data: [{ name: 'likes', values: [{ value: 3 }] }] } })

    const { query, calls } = fakeQuery([{ match: /INSERT INTO instagram_sync_runs/, rows: [{ id: '9' }] }])
    const result = await collectAnalytics({
      accountId: 'ig-1',
      tokenStore,
      query,
      now: new Date('2026-12-12T10:00:00Z'),
    })

    expect(result).toMatchObject({
      ok: true,
      snapshotDate: '2026-12-12',
      accountMetrics: true,
      mediaMetrics: true,
      mediaProcessed: 1,
    })
    expect(calls.some((call) => call.text.includes('instagram_account_snapshots'))).toBe(true)
    expect(calls.some((call) => call.text.includes('instagram_media_snapshots'))).toBe(true)
    const finish = calls.find((call) => call.text.includes('UPDATE instagram_sync_runs'))
    expect(finish?.params).toContain('success')
  })

  it('retries account insights with the core metric set', async () => {
    mocks.getProfile.mockResolvedValue({ ok: true, data: { followers_count: 1 } })
    mocks.getAccountInsights
      .mockResolvedValueOnce({ ok: false, reason: 'error', status: 400, message: 'unsupported metric' })
      .mockResolvedValueOnce({ ok: true, data: { data: [{ name: 'reach', total_value: { value: 2 } }] } })
    mocks.getMedia.mockResolvedValue({ ok: true, data: { data: [], paging: {} } })

    const { query } = fakeQuery([{ match: /INSERT INTO instagram_sync_runs/, rows: [{ id: '9' }] }])
    const result = await collectAnalytics({ accountId: 'ig-1', tokenStore, query })

    expect(mocks.getAccountInsights).toHaveBeenCalledTimes(2)
    expect(result.accountMetrics).toBe(true)
    expect(result.errors.some((error) => error.includes('full set'))).toBe(true)
  })

  it('reports a failed profile read as a failed run without throwing', async () => {
    mocks.getProfile.mockResolvedValue({ ok: false, reason: 'error', status: 401, message: 'invalid token' })
    const { query, calls } = fakeQuery([{ match: /INSERT INTO instagram_sync_runs/, rows: [{ id: '9' }] }])

    const result = await collectAnalytics({ accountId: 'ig-1', tokenStore, query })

    expect(result.ok).toBe(false)
    expect(result.accountMetrics).toBe(false)
    const finish = calls.find((call) => call.text.includes('UPDATE instagram_sync_runs'))
    expect(finish?.params).toContain('failed')
  })

  it('keeps account data when a media insight call fails', async () => {
    mocks.getProfile.mockResolvedValue({ ok: true, data: { followers_count: 1 } })
    mocks.getAccountInsights.mockResolvedValue({ ok: true, data: { data: [] } })
    mocks.getMedia.mockResolvedValue({ ok: true, data: { data: [{ id: 'm1' }], paging: {} } })
    mocks.getMediaInsights.mockResolvedValue({ ok: false, reason: 'error', status: 400, message: 'no insights' })

    const { query } = fakeQuery([{ match: /INSERT INTO instagram_sync_runs/, rows: [{ id: '9' }] }])
    const result = await collectAnalytics({ accountId: 'ig-1', tokenStore, query })

    expect(result.ok).toBe(true)
    expect(result.accountMetrics).toBe(true)
    expect(result.mediaMetrics).toBe(false)
    expect(result.mediaProcessed).toBe(1)
    expect(result.errors.length).toBeGreaterThan(0)
  })
})
