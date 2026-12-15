/**
 * Founder-only Meta integration health.
 *
 * Route: GET /api/meta/health
 *
 * Auth: Bearer META_EVENTS_API_KEY (read-only key).
 *
 * Reports configuration presence, database reachability, event counts and
 * recency, and stored-token expiry. Never returns tokens, secrets, payloads or
 * account identifiers, so the response is safe to log or paste into a
 * milestone note.
 *
 * Status: 200 when the database answered, 503 when it is not configured or not
 * reachable, 401/503 from the caller authentication.
 */
import { NextResponse } from 'next/server'
import { neon } from '@neondatabase/serverless'
import { authorizeRead } from '@/lib/meta/outbound-auth'
import { buildMetaHealthReport, type HealthQuery } from '@/lib/meta/health'
import { agencyDatabaseUrl } from '@/lib/db/connection'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function plain(body: string, status: number) {
  return new NextResponse(body, {
    status,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  })
}

export async function GET(request: Request) {
  const auth = authorizeRead(request)
  if (!auth.ok) return plain(auth.message, auth.status)

  const databaseUrl = agencyDatabaseUrl()
  let query: HealthQuery | null = null
  if (databaseUrl) {
    const sql = neon(databaseUrl)
    query = (text) => sql.query(text) as Promise<Record<string, unknown>[]>
  }

  const report = await buildMetaHealthReport(process.env, query)
  return NextResponse.json(report, { status: report.database.reachable ? 200 : 503 })
}
