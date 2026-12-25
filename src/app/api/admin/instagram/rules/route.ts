/**
 * Automation rules: list and create.
 * Founder gate: middleware on /api/admin/instagram/*.
 */
import { NextResponse } from 'next/server'
import { createRule, listRules, validateRuleInput } from '@/lib/instagram/automation'
import { resolveInstagramQuery } from '@/lib/instagram/token-store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const unavailable = () =>
  NextResponse.json({ ok: false, error: 'Database not configured' }, { status: 503 })

export async function GET() {
  const query = resolveInstagramQuery()
  if (!query) return unavailable()
  return NextResponse.json({ ok: true, rules: await listRules(query) })
}

export async function POST(request: Request) {
  const query = resolveInstagramQuery()
  if (!query) return unavailable()

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON' }, { status: 400 })
  }

  const validation = validateRuleInput(body)
  if (!validation.ok) {
    return NextResponse.json({ ok: false, error: validation.error }, { status: 400 })
  }

  try {
    const rule = await createRule(query, validation.value)
    return NextResponse.json({ ok: true, rule }, { status: 201 })
  } catch (error) {
    const message = error instanceof Error ? error.message : ''
    if (/duplicate|unique/i.test(message)) {
      return NextResponse.json(
        { ok: false, error: 'A rule with that name already exists' },
        { status: 409 },
      )
    }
    return NextResponse.json({ ok: false, error: 'Failed to create rule' }, { status: 500 })
  }
}
