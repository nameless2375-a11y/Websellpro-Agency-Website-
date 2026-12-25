/**
 * Same-origin CSRF defense for founder-admin mutations.
 *
 * Policy (applied by middleware to mutating /api/admin/* requests):
 * - Safe methods (GET/HEAD/OPTIONS) pass: they must stay read-only.
 * - Mutations REQUIRE an Origin header. Browsers always send Origin on
 *   fetch/XHR/form POSTs; the founder dashboard is browser-only (server
 *   components call lib functions directly, machine callers use the bearer
 *   routes), so a missing Origin is rejected, not bypassed.
 * - The Origin must parse as a URL and its host (incl. port) must equal
 *   the request Host header. Malformed or `null` origins reject.
 * - When a body is present, Content-Type must be application/json
 *   (charset suffix allowed). Body-less POSTs (sync, disconnect) carry none
 *   and pass the content-type leg; Origin+Host still apply.
 *
 * Content-Type is a supporting signal only — the Origin/Host match is the
 * defense. Host comparison is case-insensitive over the full host:port.
 */

export type FounderMutationCheck =
  | { ok: true }
  | { ok: false; reason: 'missing-origin' | 'malformed-origin' | 'origin-mismatch' | 'bad-content-type' }

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

export interface MutationRequestLike {
  method: string
  headers: Headers
  /** Request host (host header), via NextRequest.nextUrl.host or headers. */
  host: string
}

export function checkFounderMutation(request: MutationRequestLike): FounderMutationCheck {
  const method = request.method.toUpperCase()
  if (SAFE_METHODS.has(method)) return { ok: true }

  const origin = request.headers.get('origin')
  if (origin === null || origin.trim() === '') return { ok: false, reason: 'missing-origin' }

  let originHost: string
  try {
    const parsed = new URL(origin.trim())
    if (parsed.origin === 'null' || !parsed.host) {
      return { ok: false, reason: 'malformed-origin' }
    }
    originHost = parsed.host
  } catch {
    return { ok: false, reason: 'malformed-origin' }
  }

  const host = (request.host || request.headers.get('host') || '').trim().toLowerCase()
  if (!host || originHost.toLowerCase() !== host) {
    return { ok: false, reason: 'origin-mismatch' }
  }

  const contentLength = Number(request.headers.get('content-length') ?? 0)
  const hasBody = contentLength > 0
  if (hasBody) {
    const contentType = (request.headers.get('content-type') ?? '').toLowerCase()
    if (!contentType.startsWith('application/json')) {
      return { ok: false, reason: 'bad-content-type' }
    }
  }

  return { ok: true }
}
