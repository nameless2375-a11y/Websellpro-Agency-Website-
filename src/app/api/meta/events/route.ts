/**
 * Authenticated event retrieval for local automation (n8n, custom pollers).
 *
 * Local n8n runs on the founder's machine with no public HTTPS URL, so the
 * agency website exposes an authenticated polling endpoint instead of assuming
 * an inbound webhook. The website operates independently of n8n; this endpoint
 * is purely optional for future local automation.
 *
 * Authentication: Bearer token must match META_EVENTS_API_KEY (constant-time).
 * Query params: platform (whatsapp|instagram), since (ISO timestamp), limit.
 *
 * Route: GET /api/meta/events
 *
 * Server-only env:
 *   META_EVENTS_API_KEY   shared secret for polling authentication
 *   DATABASE_URL          Neon Postgres (Preview + Development only)
 */
import { NextResponse } from 'next/server'
import { neon } from '@neondatabase/serverless'
import { buildEventsQuery, parseLimit, parseSince } from '@/lib/meta/events-query'
import { agencyDatabaseUrl } from '@/lib/db/connection'
import { authorizeRead } from '@/lib/meta/outbound-auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function plain(body: string, status: number) {
  return new NextResponse(body, {
    status,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  })
}

export async function GET(request: Request) {
  // Shared digest-based constant-time bearer check (no length early-out).
  const auth = authorizeRead(request)
  if (!auth.ok) return plain(auth.message, auth.status)

  const url = new URL(request.url)
  const platform = url.searchParams.get('platform')
  if (platform !== 'whatsapp' && platform !== 'instagram') {
    return plain('Bad Request: platform required (whatsapp|instagram)', 400)
  }

  const since = parseSince(url.searchParams.get('since'))
  if (!since.ok) return plain('Bad Request: invalid since timestamp', 400)
  const limit = parseLimit(url.searchParams.get('limit'))

  const databaseUrl = agencyDatabaseUrl()
  if (!databaseUrl) return plain('Service Unavailable: no database', 503)
  const sql = neon(databaseUrl)

  try {
    const { text, params } = buildEventsQuery(platform, since.value, limit)
    const rows = await sql.query(text, params)
    return NextResponse.json({ platform, count: rows.length, events: rows })
  } catch {
    return plain('Service Unavailable: database error', 503)
  }
}
