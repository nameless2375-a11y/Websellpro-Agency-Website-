/**
 * Founder gate for the Instagram dashboard and its admin API.
 *
 * Basic auth is enforced in middleware so every page and mutation is covered
 * by one rule. Unconfigured credentials fail closed with 503.
 *
 * Additional hardening:
 * - Shared (Neon-backed) rate limits on authentication attempts and on admin
 *   mutations (fail closed when the shared store is unavailable).
 * - Same-origin CSRF defense for mutating /api/admin/* requests
 *   (lib/meta/csrf): Origin required and host-matched, JSON content type
 *   when a body is present. GET page/API reads are unaffected.
 */
import { NextResponse, type NextRequest } from 'next/server'
import { checkFounderAuth } from '@/lib/founder-auth'
import { checkFounderMutation } from '@/lib/meta/csrf'
import { checkRateLimit, clientIpKey } from '@/lib/meta/rate-limit'

function plain(body: string, status: number, extra: Record<string, string> = {}) {
  return new NextResponse(body, {
    status,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', ...extra },
  })
}

export async function middleware(request: NextRequest) {
  const ip = clientIpKey(request.headers)

  // Basic-auth attempts: every matched request is an auth attempt.
  const authLimit = await checkRateLimit(`founder-auth:${ip}`, 60, 60_000, { now: Date.now() })
  if (authLimit.unavailable) return plain('Service Unavailable', 503)
  if (authLimit.limited) {
    return plain('Too Many Requests', 429, {
      'retry-after': String(Math.ceil(authLimit.retryAfterMs / 1000)),
    })
  }

  const state = checkFounderAuth(request.headers.get('authorization'))

  if (state === 'ok') {
    const { pathname } = request.nextUrl
    const method = request.method.toUpperCase()
    const isAdminApi = pathname.startsWith('/api/admin/')
    const isMutation = method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS'

    if (isAdminApi && isMutation) {
      const csrf = checkFounderMutation({
        method,
        headers: request.headers,
        host: request.nextUrl.host,
      })
      if (!csrf.ok) return plain('Forbidden', 403)

      const mutationLimit = await checkRateLimit(`founder-mutation:${ip}`, 60, 60_000, {
        now: Date.now(),
      })
      if (mutationLimit.unavailable) return plain('Service Unavailable', 503)
      if (mutationLimit.limited) {
        return plain('Too Many Requests', 429, {
          'retry-after': String(Math.ceil(mutationLimit.retryAfterMs / 1000)),
        })
      }
    }

    return NextResponse.next()
  }

  if (state === 'unconfigured') {
    return plain('Founder dashboard is not configured', 503)
  }

  return new NextResponse('Authentication required', {
    status: 401,
    headers: {
      'WWW-Authenticate': 'Basic realm="WebSellPro founder", charset="UTF-8"',
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}

export const config = {
  matcher: ['/instagram/:path*', '/api/admin/instagram/:path*'],
}
