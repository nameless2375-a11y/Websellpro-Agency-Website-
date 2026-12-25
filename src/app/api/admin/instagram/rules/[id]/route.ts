/**
 * Automation rule: update (toggle / tune) or delete.
 * Founder gate: middleware on /api/admin/instagram/*.
 */
import { NextResponse } from 'next/server'
import { deleteRule, updateRule, type RuleInput } from '@/lib/instagram/automation'
import { resolveInstagramQuery } from '@/lib/instagram/token-store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type RulePatch = Partial<Pick<RuleInput, 'enabled' | 'requiresApproval' | 'matchValue' | 'actionConfig'>>

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  if (!/^\d+$/.test(id)) {
    return NextResponse.json({ ok: false, error: 'Invalid rule id' }, { status: 400 })
  }

  const query = resolveInstagramQuery()
  if (!query) {
    return NextResponse.json({ ok: false, error: 'Database not configured' }, { status: 503 })
  }

  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON' }, { status: 400 })
  }

  const patch: RulePatch = {}
  if (typeof body.enabled === 'boolean') patch.enabled = body.enabled
  if (typeof body.requiresApproval === 'boolean') patch.requiresApproval = body.requiresApproval
  if (body.matchValue === null || typeof body.matchValue === 'string') {
    patch.matchValue = body.matchValue
  }
  if (body.actionConfig && typeof body.actionConfig === 'object' && !Array.isArray(body.actionConfig)) {
    patch.actionConfig = body.actionConfig as Record<string, unknown>
  }

  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ ok: false, error: 'Nothing to update' }, { status: 400 })
  }

  const rule = await updateRule(query, id, patch)
  if (!rule) return NextResponse.json({ ok: false, error: 'Rule not found' }, { status: 404 })
  return NextResponse.json({ ok: true, rule })
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  if (!/^\d+$/.test(id)) {
    return NextResponse.json({ ok: false, error: 'Invalid rule id' }, { status: 400 })
  }

  const query = resolveInstagramQuery()
  if (!query) {
    return NextResponse.json({ ok: false, error: 'Database not configured' }, { status: 503 })
  }

  const deleted = await deleteRule(query, id)
  if (!deleted) return NextResponse.json({ ok: false, error: 'Rule not found' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
