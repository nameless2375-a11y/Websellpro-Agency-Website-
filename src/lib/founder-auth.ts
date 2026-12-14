/**
 * Founder-only authentication for the Instagram dashboard and admin API.
 *
 * HTTP Basic credentials come from FOUNDER_ADMIN_USER / FOUNDER_ADMIN_PASSWORD
 * (server-only). When either is missing the gate is closed with 503 - it never
 * falls open. Comparison has no early exit, so a wrong prefix is not
 * distinguishable by timing.
 *
 * This is a single-operator internal tool, not a user system: no sessions, no
 * registration, no password storage beyond the environment.
 */

type Env = Record<string, string | undefined>

export interface BasicCredentials {
  user: string
  password: string
}

export function founderCredentials(env: Env = process.env): BasicCredentials | null {
  const user = env.FOUNDER_ADMIN_USER
  const password = env.FOUNDER_ADMIN_PASSWORD
  return user && password ? { user, password } : null
}

/** Constant-time-ish comparison: always visits max(a,b) length, no early return. */
export function timingSafeStringEqual(a: string, b: string): boolean {
  const max = Math.max(a.length, b.length)
  let diff = a.length ^ b.length
  for (let i = 0; i < max; i += 1) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0)
  }
  return diff === 0
}

/** Parses a Basic authorization header. Returns null for anything malformed. */
export function parseBasicAuth(header: string | null): BasicCredentials | null {
  if (!header) return null
  const match = /^Basic\s+([A-Za-z0-9+/=]+)$/i.exec(header.trim())
  if (!match) return null

  let decoded: string
  try {
    decoded = atob(match[1])
  } catch {
    return null
  }

  const separator = decoded.indexOf(':')
  if (separator === -1) return null
  return { user: decoded.slice(0, separator), password: decoded.slice(separator + 1) }
}

export type FounderAuthState = 'ok' | 'unauthorized' | 'unconfigured'

export function checkFounderAuth(header: string | null, env: Env = process.env): FounderAuthState {
  const expected = founderCredentials(env)
  if (!expected) return 'unconfigured'

  const provided = parseBasicAuth(header)
  if (!provided) return 'unauthorized'

  const userOk = timingSafeStringEqual(provided.user, expected.user)
  const passwordOk = timingSafeStringEqual(provided.password, expected.password)
  return userOk && passwordOk ? 'ok' : 'unauthorized'
}
