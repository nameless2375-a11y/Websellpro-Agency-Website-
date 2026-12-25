/**
 * One-time OAuth state records for the Instagram Unified Login authorization-code flow.
 *
 * The start and callback requests are separate serverless invocations, so the
 * state and redirect URI cannot live in process memory. They are
 * persisted in `instagram_oauth_states` (migration 0004):
 *
 * - only the sha256 of the state is stored, so a database leak does not yield
 *   usable state values;
 * - no PKCE verifier (Unified Login does not use PKCE);
 * - consumption is one atomic UPDATE (consumed_at IS NULL AND expires_at > now)
 *   so a state is single-use and concurrent callbacks cannot both win;
 * - rows expire after OAUTH_STATE_TTL_MS.
 *
 * Server-only: reads no environment directly; callers pass the key.
 */
import { createHash } from 'node:crypto'

/** State is valid for one OAuth round trip, not longer. */
export const OAUTH_STATE_TTL_MS = 10 * 60 * 1000

export type Query = (text: string, params?: unknown[]) => Promise<Record<string, unknown>[]>

export interface OAuthStateInput {
  state: string
  redirectUri: string
  now?: Date
}

export interface ConsumedOAuthState {
  redirectUri: string
}

export function hashState(state: string): string {
  return createHash('sha256').update(state).digest('hex')
}

/**
 * HttpOnly cookie that binds a callback to the browser that started the flow.
 * It holds sha256(state), the same value stored in the database.
 */
export const OAUTH_STATE_COOKIE = 'ws_ig_oauth_state'

/** Reads one cookie value from a Cookie header (null when absent). */
export function readCookie(header: string | null, name: string): string | null {
  if (!header) return null
  for (const part of header.split(';')) {
    const index = part.indexOf('=')
    if (index === -1) continue
    if (part.slice(0, index).trim() !== name) continue
    try {
      return decodeURIComponent(part.slice(index + 1).trim())
    } catch {
      return null
    }
  }
  return null
}

/** Persists a pending state. Throws when the database fails. */
export async function saveOAuthState(query: Query, input: OAuthStateInput): Promise<void> {
  const now = input.now ?? new Date()
  await query(
    `INSERT INTO instagram_oauth_states
       (state_hash, redirect_uri, created_at, expires_at)
     VALUES ($1, $2, $3, $4)`,
    [
      hashState(input.state),
      input.redirectUri,
      now,
      new Date(now.getTime() + OAUTH_STATE_TTL_MS),
    ],
  )
  // Opportunistic cleanup: expired unconsumed rows otherwise accumulate
  // forever (they can never be consumed, consumeOAuthState already refuses
  // them). One bounded DELETE per new flow; indexed by expires_at.
  await query('DELETE FROM instagram_oauth_states WHERE expires_at <= $1', [now])
}

/**
 * Atomically consumes a state. Returns null for unknown, expired, already used
 * states. The row is consumed even when the state is invalid, so a bad state
 * can never leave a replayable state behind.
 */
export async function consumeOAuthState(
  query: Query,
  state: string,
  now = new Date(),
): Promise<ConsumedOAuthState | null> {
  const rows = await query(
    `UPDATE instagram_oauth_states
        SET consumed_at = $2
      WHERE state_hash = $1
        AND consumed_at IS NULL
        AND expires_at > $2
      RETURNING redirect_uri`,
    [hashState(state), now],
  )

  if (rows.length !== 1) return null
  const row = rows[0] as { redirect_uri?: unknown }
  if (typeof row.redirect_uri !== 'string') {
    return null
  }

  return {
    redirectUri: row.redirect_uri,
  }
}