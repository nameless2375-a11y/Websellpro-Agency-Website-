/**
 * Instagram automation engine.
 *
 * A webhook event is matched against enabled rules once. Every match creates
 * at most one run per (rule, event) - the UNIQUE constraint makes a retried
 * delivery idempotent. Safe actions (`record`) execute immediately; any
 * customer-facing action (`reply_comment`, `send_message`) stays in
 * `pending_approval` until a founder approves it, and it still cannot execute
 * unless INSTAGRAM_ALLOW_OUTBOUND is explicitly enabled.
 *
 * The engine takes a `Query` and an injected `ActionExecutor`, so the whole
 * lifecycle is testable without a database or Meta.
 */
import type { Query } from './token-store'
import { outboundAllowed } from './config'
import type { NormalisedInstagramEvent } from './webhook'

export type AutomationAction = 'record' | 'reply_comment' | 'send_message'
export type MatchMode = 'any' | 'contains' | 'equals' | 'prefix'
export type RunStatus = 'pending_approval' | 'approved' | 'executed' | 'failed' | 'rejected' | 'skipped'

export const AUTOMATION_ACTIONS: readonly AutomationAction[] = ['record', 'reply_comment', 'send_message']
export const MATCH_MODES: readonly MatchMode[] = ['any', 'contains', 'equals', 'prefix']
export const EVENT_TYPES = [
  'any',
  'comment',
  'mention',
  'message',
  'message_reaction',
  'message_seen',
  'message_postback',
  'message_referral',
  'other',
] as const

const EXTERNAL_ACTIONS: ReadonlySet<AutomationAction> = new Set(['reply_comment', 'send_message'])
const MAX_ATTEMPTS = 3

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const str = (value: unknown): string | null =>
  typeof value === 'string' && value.length > 0 ? value : null

export interface AutomationRule {
  id: string
  name: string
  eventType: string
  matchMode: MatchMode
  matchValue: string | null
  actionType: AutomationAction
  actionConfig: Record<string, unknown>
  requiresApproval: boolean
  enabled: boolean
  createdAt: string
  updatedAt: string
}

export interface RuleInput {
  name: string
  eventType: string
  matchMode: MatchMode
  matchValue: string | null
  actionType: AutomationAction
  actionConfig: Record<string, unknown>
  requiresApproval: boolean
  enabled: boolean
}

/** The text a matching rule sees: comment/message text, else the object id. */
export function eventText(event: NormalisedInstagramEvent): string {
  const text = str(event.payload.text)
  if (text) return text
  const message = isRecord(event.payload.message) ? str(event.payload.message.text) : null
  if (message) return message
  return event.objectId ?? ''
}

/** Does this event fire this rule? Pure; disabled rules never match. */
export function matchesRule(rule: AutomationRule, event: NormalisedInstagramEvent): boolean {
  if (!rule.enabled) return false
  if (rule.eventType !== 'any' && rule.eventType !== event.eventType) return false
  if (rule.matchMode === 'any') return true

  const needle = (rule.matchValue ?? '').toLowerCase()
  if (!needle) return false
  const haystack = eventText(event).toLowerCase()

  switch (rule.matchMode) {
    case 'contains':
      return haystack.includes(needle)
    case 'equals':
      return haystack === needle
    case 'prefix':
      return haystack.startsWith(needle)
    default:
      return false
  }
}

export interface EventContext {
  objectId: string | null
  commentId: string | null
  mediaId: string | null
  senderId: string | null
  text: string | null
}

/** Stable, non-secret context copied into a run so later execution needs no event lookup. */
export function eventContext(event: NormalisedInstagramEvent): EventContext {
  const payload = event.payload
  const media = isRecord(payload.media) ? payload.media : {}
  const sender = isRecord(payload.sender) ? payload.sender : {}
  const message = isRecord(payload.message) ? payload.message : {}

  const commentId =
    event.eventType === 'comment' || event.eventType === 'mention'
      ? (str(payload.comment_id) ?? event.objectId)
      : null

  return {
    objectId: event.objectId,
    commentId,
    mediaId: str(media.id) ?? str(payload.media_id),
    senderId: str(sender.id),
    text: str(payload.text) ?? str(message.text),
  }
}

/** True when an action changes the world outside this database. */
export function isExternalAction(action: string): action is 'reply_comment' | 'send_message' {
  return EXTERNAL_ACTIONS.has(action as AutomationAction)
}

/**
 * Whether a run must wait for a founder. External actions always wait unless
 * the founder both approved the rule and enabled outbound globally.
 */
export function needsApproval(rule: AutomationRule): boolean {
  if (!isExternalAction(rule.actionType)) return false
  return rule.requiresApproval || !outboundAllowed()
}

export function mapRule(row: Record<string, unknown>): AutomationRule {
  const iso = (value: unknown): string =>
    value instanceof Date ? value.toISOString() : typeof value === 'string' ? value : ''
  let actionConfig: Record<string, unknown> = {}
  if (isRecord(row.action_config)) actionConfig = row.action_config
  else if (typeof row.action_config === 'string') {
    try {
      const parsed = JSON.parse(row.action_config) as unknown
      if (isRecord(parsed)) actionConfig = parsed
    } catch {
      actionConfig = {}
    }
  }

  return {
    id: String(row.id ?? ''),
    name: String(row.name ?? ''),
    eventType: String(row.event_type ?? 'any'),
    matchMode: (String(row.match_mode ?? 'any') as MatchMode) ?? 'any',
    matchValue: str(row.match_value),
    actionType: String(row.action_type ?? 'record') as AutomationAction,
    actionConfig,
    requiresApproval: row.requires_approval !== false,
    enabled: row.enabled === true,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  }
}

/** Validates an untrusted rule body. */
export function validateRuleInput(
  input: unknown,
): { ok: true; value: RuleInput } | { ok: false; error: string } {
  if (!isRecord(input)) return { ok: false, error: 'body must be an object' }

  const name = typeof input.name === 'string' ? input.name.trim() : ''
  if (!name || name.length > 100) return { ok: false, error: 'name is required (max 100 chars)' }

  const eventType = typeof input.eventType === 'string' ? input.eventType : 'any'
  if (!(EVENT_TYPES as readonly string[]).includes(eventType)) {
    return { ok: false, error: `eventType must be one of ${EVENT_TYPES.join(', ')}` }
  }

  const matchMode = (typeof input.matchMode === 'string' ? input.matchMode : 'any') as MatchMode
  if (!MATCH_MODES.includes(matchMode)) {
    return { ok: false, error: `matchMode must be one of ${MATCH_MODES.join(', ')}` }
  }

  const matchValue =
    typeof input.matchValue === 'string' && input.matchValue.trim().length > 0
      ? input.matchValue.trim().slice(0, 500)
      : null
  if (matchMode !== 'any' && !matchValue) {
    return { ok: false, error: 'matchValue is required unless matchMode is any' }
  }

  const actionType = (typeof input.actionType === 'string' ? input.actionType : '') as AutomationAction
  if (!AUTOMATION_ACTIONS.includes(actionType)) {
    return { ok: false, error: `actionType must be one of ${AUTOMATION_ACTIONS.join(', ')}` }
  }

  const actionConfig = isRecord(input.actionConfig) ? input.actionConfig : {}
  if (JSON.stringify(actionConfig).length > 4000) {
    return { ok: false, error: 'actionConfig is too large' }
  }
  if (actionType !== 'record') {
    const message = typeof actionConfig.message === 'string' ? actionConfig.message.trim() : ''
    if (!message) return { ok: false, error: 'actionConfig.message is required for this action' }
    if (message.length > 1000) return { ok: false, error: 'actionConfig.message is too long' }
  }

  return {
    ok: true,
    value: {
      name,
      eventType,
      matchMode,
      matchValue,
      actionType,
      actionConfig,
      // External actions are approval-bound by default; record is safe.
      requiresApproval: actionType === 'record' ? false : input.requiresApproval !== false,
      enabled: input.enabled === true,
    },
  }
}

// ---------------------------------------------------------------------------
// Persistence
// ---------------------------------------------------------------------------

const RULE_COLUMNS =
  'id::text, name, event_type, match_mode, match_value, action_type, action_config, requires_approval, enabled, created_at, updated_at'

export async function listRules(
  query: Query,
  options: { enabledOnly?: boolean } = {},
): Promise<AutomationRule[]> {
  const rows = await query(
    `SELECT ${RULE_COLUMNS} FROM instagram_automation_rules
     ${options.enabledOnly ? 'WHERE enabled = true' : ''}
     ORDER BY created_at ASC`,
  )
  return rows.map(mapRule)
}

export async function getRule(query: Query, id: string): Promise<AutomationRule | null> {
  const rows = await query(
    `SELECT ${RULE_COLUMNS} FROM instagram_automation_rules WHERE id = $1::bigint`,
    [id],
  )
  return rows.length > 0 ? mapRule(rows[0]) : null
}

export async function createRule(query: Query, input: RuleInput): Promise<AutomationRule | null> {
  const rows = await query(
    `INSERT INTO instagram_automation_rules
       (name, event_type, match_mode, match_value, action_type, action_config, requires_approval, enabled)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8)
     RETURNING ${RULE_COLUMNS}`,
    [
      input.name,
      input.eventType,
      input.matchMode,
      input.matchValue,
      input.actionType,
      JSON.stringify(input.actionConfig),
      input.requiresApproval,
      input.enabled,
    ],
  )
  return rows.length > 0 ? mapRule(rows[0]) : null
}

export async function updateRule(
  query: Query,
  id: string,
  patch: Partial<Pick<RuleInput, 'enabled' | 'requiresApproval' | 'matchValue' | 'actionConfig'>>,
): Promise<AutomationRule | null> {
  const sets: string[] = ['updated_at = now()']
  const params: unknown[] = [id]
  if (patch.enabled !== undefined) {
    params.push(patch.enabled)
    sets.push(`enabled = $${params.length}`)
  }
  if (patch.requiresApproval !== undefined) {
    params.push(patch.requiresApproval)
    sets.push(`requires_approval = $${params.length}`)
  }
  if (patch.matchValue !== undefined) {
    params.push(patch.matchValue)
    sets.push(`match_value = $${params.length}`)
  }
  if (patch.actionConfig !== undefined) {
    params.push(JSON.stringify(patch.actionConfig))
    sets.push(`action_config = $${params.length}::jsonb`)
  }
  const rows = await query(
    `UPDATE instagram_automation_rules SET ${sets.join(', ')}
      WHERE id = $1::bigint RETURNING ${RULE_COLUMNS}`,
    params,
  )
  return rows.length > 0 ? mapRule(rows[0]) : null
}

export async function deleteRule(query: Query, id: string): Promise<boolean> {
  const rows = await query(
    'DELETE FROM instagram_automation_rules WHERE id = $1::bigint RETURNING id',
    [id],
  )
  return rows.length > 0
}

export interface RouteResult {
  matched: number
  inserted: number
  duplicates: number
  pendingApproval: number
}

/** Matches one event against every enabled rule and records the runs. */
export async function routeEvent(query: Query, event: NormalisedInstagramEvent): Promise<RouteResult> {
  const rules = await listRules(query, { enabledOnly: true })
  const context = eventContext(event)
  const result: RouteResult = { matched: 0, inserted: 0, duplicates: 0, pendingApproval: 0 }

  for (const rule of rules) {
    if (!matchesRule(rule, event)) continue
    result.matched += 1

    // Nothing external executes at routing time (there is no executor here).
    // A record action is its own execution; an external action can only be
    // pending_approval or approved (ready for the founder to execute).
    const approval = needsApproval(rule)
    const status: RunStatus = !isExternalAction(rule.actionType)
      ? 'executed'
      : approval
        ? 'pending_approval'
        : 'approved'
    const runResult = {
      context,
      message: typeof rule.actionConfig.message === 'string' ? rule.actionConfig.message : null,
      ...(status === 'executed' ? { outcome: 'recorded' } : {}),
    }

    const rows = await query(
      `INSERT INTO instagram_automation_runs
         (rule_id, event_dedupe_key, event_type, action_type, status, result)
       VALUES ($1::bigint, $2, $3, $4, $5, $6::jsonb)
       ON CONFLICT (rule_id, event_dedupe_key) DO NOTHING
       RETURNING id`,
      [rule.id, event.dedupeKey, event.eventType, rule.actionType, status, JSON.stringify(runResult)],
    )
    if (rows.length > 0) {
      result.inserted += 1
      if (approval) result.pendingApproval += 1
    } else {
      result.duplicates += 1
    }
  }

  return result
}

export interface AutomationRun {
  id: string
  ruleId: string
  eventDedupeKey: string
  eventType: string
  actionType: string
  status: RunStatus
  attempts: number
  error: string | null
  result: Record<string, unknown>
  approvedBy: string | null
  approvedAt: string | null
  createdAt: string
  updatedAt: string
}

export function mapRun(row: Record<string, unknown>): AutomationRun {
  const iso = (value: unknown): string | null =>
    value instanceof Date ? value.toISOString() : typeof value === 'string' ? value : null
  let result: Record<string, unknown> = {}
  if (isRecord(row.result)) result = row.result
  else if (typeof row.result === 'string') {
    try {
      const parsed = JSON.parse(row.result) as unknown
      if (isRecord(parsed)) result = parsed
    } catch {
      result = {}
    }
  }
  return {
    id: String(row.id ?? ''),
    ruleId: String(row.rule_id ?? ''),
    eventDedupeKey: String(row.event_dedupe_key ?? ''),
    eventType: String(row.event_type ?? ''),
    actionType: String(row.action_type ?? ''),
    status: String(row.status ?? '') as RunStatus,
    attempts: Number(row.attempts ?? 0),
    error: str(row.error),
    result,
    approvedBy: str(row.approved_by),
    approvedAt: iso(row.approved_at),
    createdAt: iso(row.created_at) ?? '',
    updatedAt: iso(row.updated_at) ?? '',
  }
}

const RUN_COLUMNS =
  'id::text, rule_id::text, event_dedupe_key, event_type, action_type, status, attempts, error, result, approved_by, approved_at, created_at, updated_at'

export async function listRuns(
  query: Query,
  options: { status?: RunStatus; limit?: number } = {},
): Promise<AutomationRun[]> {
  const params: unknown[] = []
  let where = ''
  if (options.status) {
    params.push(options.status)
    where = `WHERE status = $${params.length}`
  }
  params.push(Math.min(Math.max(options.limit ?? 50, 1), 200))
  const rows = await query(
    `SELECT ${RUN_COLUMNS} FROM instagram_automation_runs ${where}
     ORDER BY created_at DESC LIMIT $${params.length}`,
    params,
  )
  return rows.map(mapRun)
}

export async function getRun(query: Query, id: string): Promise<AutomationRun | null> {
  const rows = await query(
    `SELECT ${RUN_COLUMNS} FROM instagram_automation_runs WHERE id = $1::bigint`,
    [id],
  )
  return rows.length > 0 ? mapRun(rows[0]) : null
}

/** Approves a pending run. Returns false when it was not pending. */
export async function approveRun(
  query: Query,
  id: string,
  approvedBy: string,
  now = new Date(),
): Promise<boolean> {
  const rows = await query(
    `UPDATE instagram_automation_runs
        SET status = 'approved', approved_by = $2, approved_at = $3, updated_at = $3
      WHERE id = $1::bigint AND status = 'pending_approval'
      RETURNING id`,
    [id, approvedBy, now],
  )
  return rows.length > 0
}

/** Rejects a pending or approved run. Returns false when it cannot be rejected. */
export async function rejectRun(query: Query, id: string, now = new Date()): Promise<boolean> {
  const rows = await query(
    `UPDATE instagram_automation_runs
        SET status = 'rejected', updated_at = $2
      WHERE id = $1::bigint AND status IN ('pending_approval', 'approved')
      RETURNING id`,
    [id, now],
  )
  return rows.length > 0
}

/** Re-opens a failed run for one more attempt (max 3 total). */
export async function retryRun(query: Query, id: string, now = new Date()): Promise<boolean> {
  const rows = await query(
    `UPDATE instagram_automation_runs
        SET status = 'approved', error = NULL, updated_at = $2
      WHERE id = $1::bigint AND status = 'failed' AND attempts < $3
      RETURNING id`,
    [id, now, MAX_ATTEMPTS],
  )
  return rows.length > 0
}

/** Injected so the engine never talks to Meta itself. */
export interface ActionExecutor {
  replyComment(input: { commentId: string; message: string }): Promise<{ ok: boolean; error?: string; data?: unknown }>
  sendMessage(input: { recipientId: string; message: string }): Promise<{ ok: boolean; error?: string; data?: unknown }>
}

export interface ExecuteOutcome {
  ok: boolean
  status: RunStatus
  error?: string
}

/**
 * Executes an approved run. Refuses anything not approved, refuses external
 * actions while outbound is disabled, and records attempts/results.
 */
export async function executeRun(
  query: Query,
  runId: string,
  executor: ActionExecutor,
  now = new Date(),
): Promise<ExecuteOutcome> {
  const run = await getRun(query, runId)
  if (!run) return { ok: false, status: 'failed', error: 'run not found' }
  if (run.status !== 'approved') {
    return { ok: false, status: run.status, error: 'run is not approved' }
  }

  const context = isRecord(run.result.context) ? run.result.context : {}
  const message = str(run.result.message)

  if (!isExternalAction(run.actionType)) {
    await query(
      `UPDATE instagram_automation_runs SET status = 'executed', updated_at = $2 WHERE id = $1::bigint`,
      [runId, now],
    )
    return { ok: true, status: 'executed' }
  }

  if (!outboundAllowed()) {
    return { ok: false, status: 'approved', error: 'outbound disabled pending founder approval' }
  }
  if (!message) {
    await query(
      `UPDATE instagram_automation_runs SET status = 'failed', error = $2, updated_at = $3 WHERE id = $1::bigint`,
      [runId, 'rule has no message', now],
    )
    return { ok: false, status: 'failed', error: 'rule has no message' }
  }

  let outcome: { ok: boolean; error?: string; data?: unknown }
  if (run.actionType === 'reply_comment') {
    const commentId = str(context.commentId)
    if (!commentId) {
      await query(
        `UPDATE instagram_automation_runs SET status = 'failed', error = $2, updated_at = $3 WHERE id = $1::bigint`,
        [runId, 'event has no comment id', now],
      )
      return { ok: false, status: 'failed', error: 'event has no comment id' }
    }
    outcome = await executor.replyComment({ commentId, message })
  } else {
    const recipientId = str(context.senderId)
    if (!recipientId) {
      await query(
        `UPDATE instagram_automation_runs SET status = 'failed', error = $2, updated_at = $3 WHERE id = $1::bigint`,
        [runId, 'event has no sender id', now],
      )
      return { ok: false, status: 'failed', error: 'event has no sender id' }
    }
    outcome = await executor.sendMessage({ recipientId, message })
  }

  const attempts = run.attempts + 1
  if (outcome.ok) {
    await query(
      `UPDATE instagram_automation_runs
          SET status = 'executed', attempts = $2, result = $3::jsonb, updated_at = $4
        WHERE id = $1::bigint`,
      [runId, attempts, JSON.stringify({ ...run.result, outcome: outcome.data ?? 'ok' }), now],
    )
    return { ok: true, status: 'executed' }
  }

  const error = outcome.error ?? 'action failed'
  await query(
    `UPDATE instagram_automation_runs
        SET status = 'failed', attempts = $2, error = $3, updated_at = $4
      WHERE id = $1::bigint`,
    [runId, attempts, error.slice(0, 500), now],
  )
  return { ok: false, status: 'failed', error }
}
