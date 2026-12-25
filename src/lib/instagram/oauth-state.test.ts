import { describe, expect, it, vi } from 'vitest'
import {
  OAUTH_STATE_TTL_MS,
  consumeOAuthState,
  hashState,
  saveOAuthState,
} from './oauth-state'

const STATE = 'synthetic-state-value'
const REDIRECT = 'https://www.websellpro.si/api/auth/instagram/callback'

type QueryMock = ReturnType<typeof vi.fn>
const asQuery = (mock: QueryMock) => mock as unknown as (text: string, params?: unknown[]) => Promise<Record<string, unknown>[]>

describe('saveOAuthState (Unified Login - no PKCE)', () => {
  it('stores only the state hash and redirect URI with an expiry', async () => {
    const query = vi.fn().mockResolvedValue([])
    const now = new Date('2026-12-11T10:00:00.000Z')

    await saveOAuthState(asQuery(query), {
      state: STATE,
      redirectUri: REDIRECT,
      now,
    })

    const [text, params] = query.mock.calls[0] as [string, unknown[]]
    expect(text).toContain('INSERT INTO instagram_oauth_states')
    expect(params[0]).toBe(hashState(STATE))
    expect(params[0]).not.toContain(STATE)
    expect(params[1]).toBe(REDIRECT)
    expect(params[2]).toEqual(now)
    expect(params[3]).toEqual(new Date(now.getTime() + OAUTH_STATE_TTL_MS))
    // Only 4 params: state_hash, redirect_uri, created_at, expires_at (no code_verifier_encrypted)
    expect(params).toHaveLength(4)
  })

  it('propagates a database failure', async () => {
    const query = vi.fn().mockRejectedValue(new Error('db down'))
    await expect(
      saveOAuthState(asQuery(query), {
        state: STATE,
        redirectUri: REDIRECT,
      }),
    ).rejects.toThrow('db down')
  })

  it('cleans up expired state rows on save', async () => {
    const query = vi.fn().mockResolvedValue([])
    await saveOAuthState(asQuery(query), { state: STATE, redirectUri: REDIRECT })
    expect(
      query.mock.calls.some(([text]) => String(text).includes('DELETE FROM instagram_oauth_states')),
    ).toBe(true)
  })
})

describe('consumeOAuthState (Unified Login - no PKCE)', () => {
  const row = () => ({
    redirect_uri: REDIRECT,
  })

  it('consumes a valid state atomically and returns the redirect URI', async () => {
    const query = vi.fn().mockResolvedValue([row()])
    const now = new Date('2026-12-11T10:05:00.000Z')

    const result = await consumeOAuthState(asQuery(query), STATE, now)

    expect(result).toEqual({ redirectUri: REDIRECT })
    const [text, params] = query.mock.calls[0] as [string, unknown[]]
    expect(text).toContain('consumed_at IS NULL')
    expect(text).toContain('expires_at > $2')
    expect(text).toContain('RETURNING redirect_uri')
    expect(params[0]).toBe(hashState(STATE))
    expect(params[1]).toEqual(now)
  })

  it.each([
    ['unknown state', []],
    ['expired state', []],
    ['already consumed state', []],
    ['missing state row', []],
  ])('returns null for %s (no row returned)', async (_label, rows) => {
    const query = vi.fn().mockResolvedValue(rows)
    await expect(consumeOAuthState(asQuery(query), STATE)).resolves.toBeNull()
  })

  it('is single-use: a replay gets nothing', async () => {
    const query = vi.fn().mockResolvedValueOnce([row()]).mockResolvedValueOnce([])
    const q = asQuery(query)

    await expect(consumeOAuthState(q, STATE)).resolves.toEqual({
      redirectUri: REDIRECT,
    })
    await expect(consumeOAuthState(q, STATE)).resolves.toBeNull()
  })

  it('lets only one of two concurrent consumptions win', async () => {
    let available = true
    const query = vi.fn(async () => {
      if (!available) return []
      available = false
      return [row()]
    })

    const results = await Promise.all([
      consumeOAuthState(asQuery(query), STATE),
      consumeOAuthState(asQuery(query), STATE),
    ])

    expect(results.filter((result) => result !== null)).toHaveLength(1)
    expect(results.filter((result) => result === null)).toHaveLength(1)
  })

  it('returns null for a malformed stored row', async () => {
    const query = vi.fn().mockResolvedValue([{ redirect_uri: 42 }])
    await expect(consumeOAuthState(asQuery(query), STATE)).resolves.toBeNull()
  })

  it('propagates a database failure so the route can fail closed', async () => {
    const query = vi.fn().mockRejectedValue(new Error('db down'))
    await expect(consumeOAuthState(asQuery(query), STATE)).rejects.toThrow('db down')
  })
})