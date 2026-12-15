/**
 * Server-side repository for stored Instagram access tokens.
 *
 * One row per Instagram professional account in `instagram_tokens`
 * (migrations 0003 and 0005). Tokens are stored encrypted (AES-256-GCM via
 * `META_ENCRYPTION_KEY`) and are only decrypted inside server code right
 * before a Graph call. Nothing here returns token material to a caller
 * outside the server.
 *
 * Functions take a `Query` so they are testable without a database; the
 * `resolveInstagramQuery` helper is the only place DATABASE_URL is read.
 */
import { neon } from '@neondatabase/serverless'
import { decrypt } from '@/lib/meta/crypto'
import { agencyDatabaseUrl } from '@/lib/db/connection'
import { expectedInstagramUsername, normalizeInstagramUsername } from './config'

export type Query = (text: string, params?: unknown[]) => Promise<Record<string, unknown>[]>

export interface StoredInstagramToken {
  accountId: string
  username: string
  encryptedToken: string
  tokenType: string
  expiresAt: Date | null
  configId: string | null
  clientBusinessId: string | null
  accountIds: string[]
  updatedAt: Date | null
}

export interface SaveTokenInput {
  accountId: string
  username: string
  encryptedToken: string
  tokenType: string
  expiresAt: Date | null
  configId: string | null
  clientBusinessId: string | null
  accountIds: string[]
}

const COLUMNS = [
  'instagram_account_id',
  'username',
  'access_token_encrypted',
  'token_type',
  'expires_at',
  'config_id',
  'client_business_id',
  'account_ids',
  'updated_at',
].join(', ')

function text(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function optionalText(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}

function toDate(value: unknown): Date | null {
  if (value instanceof Date) return value
  if (typeof value === 'string' && value) {
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? null : date
  }
  return null
}

export function mapTokenRow(row: Record<string, unknown>): StoredInstagramToken {
  return {
    accountId: text(row.instagram_account_id),
    username: text(row.username),
    encryptedToken: text(row.access_token_encrypted),
    tokenType: text(row.token_type) || 'unknown',
    expiresAt: toDate(row.expires_at),
    configId: optionalText(row.config_id),
    clientBusinessId: optionalText(row.client_business_id),
    accountIds: text(row.account_ids)
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean),
    updatedAt: toDate(row.updated_at),
  }
}

export async function loadToken(
  query: Query,
  accountId: string,
): Promise<StoredInstagramToken | null> {
  const rows = await query(
    `SELECT ${COLUMNS} FROM instagram_tokens WHERE instagram_account_id = $1`,
    [accountId],
  )
  return rows.length > 0 ? mapTokenRow(rows[0]) : null
}

export async function loadLatestToken(query: Query): Promise<StoredInstagramToken | null> {
  const rows = await query(
    `SELECT ${COLUMNS} FROM instagram_tokens ORDER BY updated_at DESC LIMIT 1`,
  )
  return rows.length > 0 ? mapTokenRow(rows[0]) : null
}

export async function listTokens(query: Query): Promise<StoredInstagramToken[]> {
  const rows = await query(`SELECT ${COLUMNS} FROM instagram_tokens ORDER BY updated_at DESC`)
  return rows.map(mapTokenRow)
}

/**
 * Loads the token bound to the configured account
 * (INSTAGRAM_EXPECTED_USERNAME, normalized). Fail closed: no configured
 * expected username, or no stored row matching it, returns null — the
 * latest row is never silently substituted. The tokens table holds one
 * row per account, so scanning it here is bounded by account count.
 */
export async function loadExpectedToken(
  query: Query,
  expected?: string,
): Promise<StoredInstagramToken | null> {
  const wanted = expected !== undefined ? normalizeInstagramUsername(expected) : expectedInstagramUsername()
  if (!wanted) return null
  const tokens = await listTokens(query)
  return tokens.find((token) => normalizeInstagramUsername(token.username) === wanted) ?? null
}

/** Removes the stored connection. Returns true when a row was deleted. */
export async function deleteToken(query: Query, accountId: string): Promise<boolean> {
  const rows = await query(
    'DELETE FROM instagram_tokens WHERE instagram_account_id = $1 RETURNING instagram_account_id',
    [accountId],
  )
  return rows.length > 0
}

/** Inserts or refreshes the token row for one account. */
export async function saveToken(query: Query, input: SaveTokenInput): Promise<void> {
  await query(
    `INSERT INTO instagram_tokens
       (instagram_account_id, username, access_token_encrypted, token_type, expires_at,
        updated_at, config_id, client_business_id, account_ids)
     VALUES ($1, $2, $3, $4, $5, now(), $6, $7, $8)
     ON CONFLICT (instagram_account_id) DO UPDATE
       SET username = EXCLUDED.username,
           access_token_encrypted = EXCLUDED.access_token_encrypted,
           token_type = EXCLUDED.token_type,
           expires_at = EXCLUDED.expires_at,
           updated_at = now(),
           config_id = EXCLUDED.config_id,
           client_business_id = EXCLUDED.client_business_id,
           account_ids = EXCLUDED.account_ids`,
    [
      input.accountId,
      input.username,
      input.encryptedToken,
      input.tokenType,
      input.expiresAt,
      input.configId,
      input.clientBusinessId,
      input.accountIds.join(','),
    ],
  )
}

/** Resolves a Neon-backed query function, or null when DATABASE_URL is absent. */
export function resolveInstagramQuery(): Query | null {
  const databaseUrl = agencyDatabaseUrl()
  if (!databaseUrl) return null
  const sql = neon(databaseUrl)
  return (text, params) => sql.query(text, params) as Promise<Record<string, unknown>[]>
}

export interface InstagramTokenContext {
  accountId: string
  tokenStore: { load(accountId: string): Promise<{ encryptedToken: string } | null> }
}

/**
 * Loads the identity-bound account (INSTAGRAM_EXPECTED_USERNAME) and a
 * token store bound to the database. Routes use this instead of each
 * re-implementing the query. Returns null when the database, the expected
 * username, or a matching stored token is missing (caller: 503).
 */
export async function resolveInstagramTokenContext(): Promise<InstagramTokenContext | null> {
  const query = resolveInstagramQuery()
  if (!query) return null
  // Identity-bound: only the configured account's token may be used at
  // runtime. A different account's row (e.g. stored before this control
  // existed) yields null -> callers answer 503, never silently switch.
  const bound = await loadExpectedToken(query)
  if (!bound) return null
  return {
    accountId: bound.accountId,
    tokenStore: {
      async load(accountId: string) {
        const token = await loadToken(query, accountId)
        return token ? { encryptedToken: token.encryptedToken } : null
      },
    },
  }
}

/** Decrypts a stored token for an immediate server-side Graph call. */
export function decryptStoredToken(
  token: StoredInstagramToken,
  key: string | undefined = process.env.META_ENCRYPTION_KEY,
): string | null {
  if (!key || !token.encryptedToken) return null
  return decrypt(token.encryptedToken, key)
}

/** Token state for the dashboard, with no token material. */
export interface TokenStatus {
  accountId: string
  username: string
  tokenType: string
  expiresAt: string | null
  /** null when Meta reported no expiry (unknown, not "never"). */
  expired: boolean | null
  updatedAt: string | null
  linkedAccounts: number
}

export function tokenStatus(token: StoredInstagramToken, now = new Date()): TokenStatus {
  return {
    accountId: token.accountId,
    username: token.username,
    tokenType: token.tokenType,
    expiresAt: token.expiresAt ? token.expiresAt.toISOString() : null,
    expired: token.expiresAt ? token.expiresAt.getTime() <= now.getTime() : null,
    updatedAt: token.updatedAt ? token.updatedAt.toISOString() : null,
    linkedAccounts: token.accountIds.length,
  }
}
