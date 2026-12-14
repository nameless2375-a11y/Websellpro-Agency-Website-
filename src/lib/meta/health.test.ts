import { describe, expect, it } from 'vitest'
import { buildMetaHealthReport, type HealthQuery } from './health'

const NOW = new Date('2026-12-11T10:00:00.000Z')

function env(overrides: Record<string, string | undefined> = {}): Record<string, string | undefined> {
  return {
    VERCEL_ENV: 'preview',
    DATABASE_URL: 'postgresql://synthetic@example.invalid/db',
    META_ENCRYPTION_KEY: 'synthetic-encryption-key',
    META_EVENTS_API_KEY: 'synthetic-read-key',
    META_OUTBOUND_API_KEY: 'synthetic-outbound-key',
    META_WHATSAPP_VERIFY_TOKEN: 'synthetic-wa-token',
    META_APP_SECRET: 'synthetic-app-secret',
    INSTAGRAM_APP_ID: 'synthetic-app-id',
    INSTAGRAM_APP_SECRET: 'synthetic-ig-secret',
    INSTAGRAM_VERIFY_TOKEN: 'synthetic-ig-token',
    ...overrides,
  }
}

function query(
  rows: Record<string, Record<string, unknown>[]> = {},
): HealthQuery {
  return async (text) => {
    if (text.includes('whatsapp_events')) return rows.whatsapp ?? []
    if (text.includes('instagram_events')) return rows.instagram ?? []
    if (text.includes('instagram_tokens')) return rows.tokens ?? []
    return []
  }
}

describe('buildMetaHealthReport', () => {
  it('reports configuration presence without ever returning a value', async () => {
    const report = await buildMetaHealthReport(env(), query())
    const serialised = JSON.stringify(report)

    expect(report.whatsapp.verifyToken).toBe('configured')
    expect(report.whatsapp.appSecret).toBe('configured')
    expect(report.instagram.appId).toBe('configured')
    expect(report.instagram.appSecret).toBe('configured')
    expect(report.instagram.verifyToken).toBe('configured')
    expect(report.encryption).toBe('configured')
    expect(report.readApiKey).toBe('configured')
    expect(report.outbound.callerKey).toBe('configured')

    for (const value of [
      'synthetic-encryption-key',
      'synthetic-read-key',
      'synthetic-outbound-key',
      'synthetic-wa-token',
      'synthetic-app-secret',
      'synthetic-ig-secret',
      'synthetic-ig-token',
      'synthetic-app-id',
    ]) {
      expect(serialised).not.toContain(value)
    }
  })

  it('marks missing configuration as missing', async () => {
    const report = await buildMetaHealthReport(
      env({
        META_APP_SECRET: undefined,
        INSTAGRAM_APP_SECRET: undefined,
        META_ENCRYPTION_KEY: undefined,
        META_EVENTS_API_KEY: undefined,
        META_OUTBOUND_API_KEY: undefined,
      }),
      query(),
    )
    expect(report.whatsapp.appSecret).toBe('missing')
    expect(report.instagram.appSecret).toBe('missing')
    expect(report.encryption).toBe('missing')
    expect(report.readApiKey).toBe('missing')
    expect(report.outbound.callerKey).toBe('missing')
  })

  it('reports the environment name', async () => {
    expect((await buildMetaHealthReport(env(), query())).environment).toBe('preview')
    expect(
      (await buildMetaHealthReport(env({ VERCEL_ENV: undefined }), query())).environment,
    ).toBe('unknown')
  })

  it('distinguishes forwarding disabled, ready and misconfigured', async () => {
    expect((await buildMetaHealthReport(env(), query())).whatsapp.forwarding).toBe('disabled')
    expect(
      (
        await buildMetaHealthReport(
          env({
            WHATSAPP_FORWARDING_URL: 'https://receiver.example.com/events',
            WHATSAPP_FORWARDING_SECRET: 'x'.repeat(32),
          }),
          query(),
        )
      ).whatsapp.forwarding,
    ).toBe('ready')
    expect(
      (
        await buildMetaHealthReport(
          env({
            WHATSAPP_FORWARDING_URL: 'https://receiver.example.com/events',
            WHATSAPP_FORWARDING_SECRET: 'short',
          }),
          query(),
        )
      ).whatsapp.forwarding,
    ).toBe('misconfigured')
  })

  it('reports no events and no reachability without a database client', async () => {
    const report = await buildMetaHealthReport(env(), null)
    expect(report.database).toEqual({ configured: true, reachable: false })
    expect(report.whatsapp.events).toBeNull()
    expect(report.instagram.events).toBeNull()
  })

  it('reads event counts, recency and token expiry from the database', async () => {
    const report = await buildMetaHealthReport(
      env(),
      query({
        whatsapp: [{ total: 12, last_24h: 3, last_received: '2026-12-11T09:00:00.000Z' }],
        instagram: [{ total: 7, last_24h: 1, last_received: new Date('2026-12-11T08:30:00.000Z') }],
        tokens: [{ accounts: 1, expires_at: '2026-12-20T00:00:00.000Z' }],
      }),
      NOW,
    )

    expect(report.database.reachable).toBe(true)
    expect(report.whatsapp.events).toEqual({
      total: 12,
      last24h: 3,
      lastReceivedAt: '2026-12-11T09:00:00.000Z',
      duplicates: 'not_tracked',
    })
    expect(report.instagram.events?.lastReceivedAt).toBe('2026-12-11T08:30:00.000Z')
    expect(report.instagram.storedAccounts).toBe(1)
    expect(report.instagram.tokenExpiresAt).toBe('2026-12-20T00:00:00.000Z')
    expect(report.instagram.tokenExpired).toBe(false)
  })

  it('marks an expired token and leaves an unknown expiry unknown', async () => {
    const expired = await buildMetaHealthReport(
      env(),
      query({ tokens: [{ accounts: 1, expires_at: '2026-12-01T00:00:00.000Z' }] }),
      NOW,
    )
    expect(expired.instagram.tokenExpired).toBe(true)

    const unknown = await buildMetaHealthReport(
      env(),
      query({ tokens: [{ accounts: 1, expires_at: null }] }),
      NOW,
    )
    expect(unknown.instagram.tokenExpiresAt).toBeNull()
    expect(unknown.instagram.tokenExpired).toBeNull()
  })

  it('surfaces a database failure as unreachable, never as healthy', async () => {
    const failing: HealthQuery = async () => {
      throw new Error('connection refused')
    }
    const report = await buildMetaHealthReport(env(), failing, NOW)
    expect(report.database.reachable).toBe(false)
    expect(report.whatsapp.events).toBeNull()
    expect(report.instagram.events).toBeNull()
  })
})
