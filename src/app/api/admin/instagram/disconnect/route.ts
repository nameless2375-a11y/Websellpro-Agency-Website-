/**
 * Disconnects the stored Instagram account (deletes the encrypted token row).
 * This is a local, reversible-by-reconnecting action; no Meta message is sent.
 * Founder gate: middleware on /api/admin/instagram/*.
 */
import { NextResponse } from 'next/server'
import { deleteToken, resolveInstagramQuery, resolveInstagramTokenContext } from '@/lib/instagram/token-store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST() {
  const context = await resolveInstagramTokenContext()
  const query = resolveInstagramQuery()
  if (!context || !query) {
    return NextResponse.json({ ok: false, error: 'No Instagram account is connected' }, { status: 404 })
  }

  const deleted = await deleteToken(query, context.accountId)
  return NextResponse.json({ ok: deleted, accountId: context.accountId })
}
