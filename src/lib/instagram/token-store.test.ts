import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { loadExpectedToken, type Query } from './token-store'

function row(accountId: string, username: string) {
  return {
    instagram_account_id: accountId,
    username,
    access_token_encrypted: 'encrypted-synthetic',
    token_type: 'system_user',
    expires_at: null,
    config_id: 'cfg-1',
    client_business_id: null,
    account_ids: accountId,
    updated_at: new Date('2026-12-11T10:00:00.000Z'),
  }
}

function queryReturning(rows: Array<Record<string, unknown>>): Query {
  return (async (text: string) => {
    if (String(text).includes('FROM instagram_tokens')) return rows
    return []
  }) as Query
}

const originalExpected = process.env.INSTAGRAM_EXPECTED_USERNAME

beforeEach(() => {
  delete process.env.INSTAGRAM_EXPECTED_USERNAME
})
afterEach(() => {
  if (originalExpected === undefined) delete process.env.INSTAGRAM_EXPECTED_USERNAME
  else process.env.INSTAGRAM_EXPECTED_USERNAME = originalExpected
})

describe('loadExpectedToken (identity-bound runtime selection)', () => {
  it('returns the stored token for the expected account among several rows', async () => {
    const query = queryReturning([row('ig-2', 'someone.else'), row('ig-1', 'websellpro.si')])
    const token = await loadExpectedToken(query, 'websellpro.si')
    expect(token?.accountId).toBe('ig-1')
  })

  it('matches case/@/whitespace variants', async () => {
    const query = queryReturning([row('ig-1', 'WebSellPro.SI')])
    expect((await loadExpectedToken(query, ' @websellpro.si '))?.accountId).toBe('ig-1')
  })

  it('returns null when only a different account is stored (no silent switch)', async () => {
    const query = queryReturning([row('ig-2', 'someone.else')])
    expect(await loadExpectedToken(query, 'websellpro.si')).toBeNull()
  })

  it('returns null when the expected username is not configured', async () => {
    const query = queryReturning([row('ig-1', 'websellpro.si')])
    expect(await loadExpectedToken(query)).toBeNull()
    expect(await loadExpectedToken(query, '')).toBeNull()
    expect(await loadExpectedToken(query, '  ')).toBeNull()
  })

  it('reads the expected username from the environment by default', async () => {
    process.env.INSTAGRAM_EXPECTED_USERNAME = '@WebSellPro.si'
    const query = queryReturning([row('ig-1', 'websellpro.si')])
    expect((await loadExpectedToken(query))?.accountId).toBe('ig-1')
  })

  it('reconnection: newest matching row wins deterministically (list order)', async () => {
    // listTokens orders by updated_at DESC in SQL; first match in that
    // order is the freshest reconnect for the same account.
    const query = queryReturning([row('ig-1-new', 'websellpro.si'), row('ig-1-old', 'websellpro.si')])
    expect((await loadExpectedToken(query, 'websellpro.si'))?.accountId).toBe('ig-1-new')
  })

  it('propagates a database failure instead of guessing', async () => {
    const failing = (async () => {
      throw new Error('db down')
    }) as unknown as Query
    await expect(loadExpectedToken(failing, 'websellpro.si')).rejects.toThrow('db down')
  })
})
