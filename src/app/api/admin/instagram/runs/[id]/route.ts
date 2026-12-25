/**
 * Automation run lifecycle: approve, reject, retry, execute.
 *
 * Approval is a founder action (founder gate from middleware). Execution of a
 * customer-facing action additionally requires INSTAGRAM_ALLOW_OUTBOUND=true;
 * without it the engine refuses and the run stays approved.
 */
import { NextResponse } from 'next/server'
import {
  approveRun,
  executeRun,
  rejectRun,
  retryRun,
  type ActionExecutor,
} from '@/lib/instagram/automation'
import { replyToComment, sendMessage } from '@/lib/instagram/api'
import { resolveInstagramQuery, resolveInstagramTokenContext } from '@/lib/instagram/token-store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const ACTIONS = new Set(['approve', 'reject', 'retry', 'execute'])

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  if (!/^\d+$/.test(id)) {
    return NextResponse.json({ ok: false, error: 'Invalid run id' }, { status: 400 })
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

  const action = typeof body.action === 'string' ? body.action : ''
  if (!ACTIONS.has(action)) {
    return NextResponse.json(
      { ok: false, error: 'action must be one of approve, reject, retry, execute' },
      { status: 400 },
    )
  }

  if (action === 'approve') {
    const ok = await approveRun(query, id, 'founder')
    return ok
      ? NextResponse.json({ ok: true })
      : NextResponse.json({ ok: false, error: 'Run is not pending approval' }, { status: 409 })
  }

  if (action === 'reject') {
    const ok = await rejectRun(query, id)
    return ok
      ? NextResponse.json({ ok: true })
      : NextResponse.json({ ok: false, error: 'Run cannot be rejected' }, { status: 409 })
  }

  if (action === 'retry') {
    const ok = await retryRun(query, id)
    return ok
      ? NextResponse.json({ ok: true })
      : NextResponse.json(
          { ok: false, error: 'Only a failed run under the attempt limit can be retried' },
          { status: 409 },
        )
  }

  // execute
  const context = await resolveInstagramTokenContext()
  if (!context) {
    return NextResponse.json({ ok: false, error: 'No Instagram account is connected' }, { status: 503 })
  }

  const executor: ActionExecutor = {
    async replyComment({ commentId, message }) {
      const result = await replyToComment(context.tokenStore, context.accountId, commentId, message)
      return result.ok
        ? { ok: true, data: result.data }
        : {
            ok: false,
            error: result.reason === 'not_configured' ? 'Token not configured' : result.message,
          }
    },
    async sendMessage({ recipientId, message }) {
      const result = await sendMessage(context.tokenStore, context.accountId, recipientId, message)
      return result.ok
        ? { ok: true, data: result.data }
        : {
            ok: false,
            error: result.reason === 'not_configured' ? 'Token not configured' : result.message,
          }
    },
  }

  const outcome = await executeRun(query, id, executor)
  return NextResponse.json(outcome, { status: outcome.ok ? 200 : 409 })
}
