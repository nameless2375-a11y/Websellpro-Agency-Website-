import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  approveRun,
  eventContext,
  executeRun,
  matchesRule,
  needsApproval,
  rejectRun,
  retryRun,
  routeEvent,
  validateRuleInput,
  type ActionExecutor,
  type AutomationRule,
} from './automation'
import type { NormalisedInstagramEvent } from './webhook'

const originalOutbound = process.env.INSTAGRAM_ALLOW_OUTBOUND

afterEach(() => {
  if (originalOutbound === undefined) delete process.env.INSTAGRAM_ALLOW_OUTBOUND
  else process.env.INSTAGRAM_ALLOW_OUTBOUND = originalOutbound
})

function rule(overrides: Partial<AutomationRule> = {}): AutomationRule {
  return {
    id: '1',
    name: 'r',
    eventType: 'comment',
    matchMode: 'contains',
    matchValue: 'price',
    actionType: 'record',
    actionConfig: {},
    requiresApproval: false,
    enabled: true,
    createdAt: '',
    updatedAt: '',
    ...overrides,
  }
}

function event(overrides: Partial<NormalisedInstagramEvent> = {}): NormalisedInstagramEvent {
  return {
    dedupeKey: 'k1',
    eventType: 'comment',
    field: 'comments',
    accountId: 'ig-1',
    objectId: 'c1',
    providerTimestamp: null,
    payload: { text: 'What is the price?', comment_id: 'c1' },
    ...overrides,
  }
}

function fakeQuery(handlers: Array<{ match: RegExp; rows: unknown[] }> = []) {
  const calls: Array<{ text: string; params?: unknown[] }> = []
  const query = async (text: string, params?: unknown[]) => {
    calls.push({ text, params })
    for (const handler of handlers) {
      if (handler.match.test(text)) return handler.rows as Record<string, unknown>[]
    }
    return [] as Record<string, unknown>[]
  }
  return { query, calls }
}

function runRow(overrides: Record<string, unknown> = {}) {
  return {
    id: '5',
    rule_id: '1',
    event_dedupe_key: 'k1',
    event_type: 'comment',
    action_type: 'record',
    status: 'approved',
    attempts: 0,
    error: null,
    result: { context: { commentId: 'c1' }, message: 'Thanks for asking' },
    approved_by: 'founder',
    approved_at: null,
    created_at: null,
    updated_at: null,
    ...overrides,
  }
}

describe('matchesRule', () => {
  it('never matches a disabled rule', () => {
    expect(matchesRule(rule({ enabled: false }), event())).toBe(false)
  })

  it('matches event type and text mode', () => {
    expect(matchesRule(rule(), event())).toBe(true)
    expect(matchesRule(rule({ matchValue: 'refund' }), event())).toBe(false)
    expect(matchesRule(rule({ eventType: 'message' }), event())).toBe(false)
    expect(matchesRule(rule({ matchMode: 'equals', matchValue: 'what is the price?' }), event())).toBe(true)
    expect(matchesRule(rule({ matchMode: 'prefix', matchValue: 'what' }), event())).toBe(true)
  })

  it('matches every event of the type when mode is any', () => {
    expect(matchesRule(rule({ matchMode: 'any', matchValue: null }), event())).toBe(true)
  })
})

describe('needsApproval', () => {
  it('always gates external actions while outbound is disabled', () => {
    delete process.env.INSTAGRAM_ALLOW_OUTBOUND
    expect(needsApproval(rule({ actionType: 'reply_comment', requiresApproval: false }))).toBe(true)
  })

  it('allows a pre-approved external rule only when outbound is enabled', () => {
    process.env.INSTAGRAM_ALLOW_OUTBOUND = 'true'
    expect(needsApproval(rule({ actionType: 'reply_comment', requiresApproval: false }))).toBe(false)
    expect(needsApproval(rule({ actionType: 'reply_comment', requiresApproval: true }))).toBe(true)
  })

  it('never gates a record action', () => {
    expect(needsApproval(rule({ actionType: 'record', requiresApproval: true }))).toBe(false)
  })
})

describe('eventContext', () => {
  it('keeps comment and sender ids for later execution', () => {
    expect(eventContext(event()).commentId).toBe('c1')
    const dm = event({
      eventType: 'message',
      objectId: 'mid-1',
      payload: { sender: { id: 'psid-1' }, message: { mid: 'mid-1', text: 'hi' } },
    })
    expect(eventContext(dm)).toMatchObject({ senderId: 'psid-1', text: 'hi', commentId: null })
  })
})

describe('validateRuleInput', () => {
  it('accepts a complete record rule', () => {
    const result = validateRuleInput({ name: 'Log comments', eventType: 'comment', matchMode: 'any', actionType: 'record' })
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.value.requiresApproval).toBe(false)
  })

  it('rejects unknown event types and missing match values', () => {
    expect(validateRuleInput({ name: 'x', eventType: 'nope', actionType: 'record' }).ok).toBe(false)
    expect(
      validateRuleInput({ name: 'x', eventType: 'comment', matchMode: 'contains', actionType: 'record' }).ok,
    ).toBe(false)
  })

  it('requires a message for customer-facing actions', () => {
    expect(
      validateRuleInput({ name: 'x', eventType: 'comment', matchMode: 'any', actionType: 'reply_comment' }).ok,
    ).toBe(false)
    const ok = validateRuleInput({
      name: 'x',
      eventType: 'comment',
      matchMode: 'any',
      actionType: 'reply_comment',
      actionConfig: { message: 'Thanks!' },
    })
    expect(ok.ok).toBe(true)
  })
})

describe('routeEvent', () => {
  const ruleRow = {
    id: '1',
    name: 'Reply to price questions',
    event_type: 'comment',
    match_mode: 'contains',
    match_value: 'price',
    action_type: 'reply_comment',
    action_config: { message: 'Our pricing is on the website.' },
    requires_approval: true,
    enabled: true,
    created_at: null,
    updated_at: null,
  }

  it('creates one pending run for a matching external rule', async () => {
    const { query } = fakeQuery([
      { match: /FROM instagram_automation_rules/, rows: [ruleRow] },
      { match: /INSERT INTO instagram_automation_runs/, rows: [{ id: '10' }] },
    ])
    const result = await routeEvent(query, event())
    expect(result).toMatchObject({ matched: 1, inserted: 1, duplicates: 0, pendingApproval: 1 })
  })

  it('is idempotent for a redelivered event', async () => {
    const { query } = fakeQuery([
      { match: /FROM instagram_automation_rules/, rows: [ruleRow] },
      { match: /INSERT INTO instagram_automation_runs/, rows: [] },
    ])
    const result = await routeEvent(query, event())
    expect(result).toMatchObject({ matched: 1, inserted: 0, duplicates: 1 })
  })

  it('never marks an external run executed: a pre-approved one is approved', async () => {
    process.env.INSTAGRAM_ALLOW_OUTBOUND = 'true'
    const { query, calls } = fakeQuery([
      {
        match: /FROM instagram_automation_rules/,
        rows: [{ ...ruleRow, requires_approval: false }],
      },
      { match: /INSERT INTO instagram_automation_runs/, rows: [{ id: '10' }] },
    ])
    const result = await routeEvent(query, event())
    expect(result).toMatchObject({ matched: 1, inserted: 1, pendingApproval: 0 })
    const insert = calls.find((call) => call.text.includes('INSERT INTO instagram_automation_runs'))
    expect(insert?.params).toContain('approved')
    expect(insert?.params).not.toContain('executed')
  })
})

describe('run lifecycle', () => {
  it('approves only a pending run', async () => {
    const ok = fakeQuery([{ match: /UPDATE instagram_automation_runs/, rows: [{ id: '5' }] }])
    expect(await approveRun(ok.query, '5', 'founder')).toBe(true)

    const stale = fakeQuery([{ match: /UPDATE instagram_automation_runs/, rows: [] }])
    expect(await approveRun(stale.query, '5', 'founder')).toBe(false)
  })

  it('rejects and retries through guarded updates', async () => {
    const yes = fakeQuery([{ match: /UPDATE instagram_automation_runs/, rows: [{ id: '5' }] }])
    expect(await rejectRun(yes.query, '5')).toBe(true)
    expect(await retryRun(yes.query, '5')).toBe(true)

    const no = fakeQuery([{ match: /UPDATE instagram_automation_runs/, rows: [] }])
    expect(await rejectRun(no.query, '5')).toBe(false)
    expect(await retryRun(no.query, '5')).toBe(false)
  })

  it('refuses to execute a run that is not approved', async () => {
    const { query } = fakeQuery([{ match: /FROM instagram_automation_runs/, rows: [runRow({ status: 'pending_approval' })] }])
    const executor: ActionExecutor = { replyComment: vi.fn(), sendMessage: vi.fn() }
    const outcome = await executeRun(query, '5', executor)
    expect(outcome.ok).toBe(false)
    expect(executor.replyComment).not.toHaveBeenCalled()
  })

  it('executes a record run without external calls', async () => {
    const { query } = fakeQuery([
      { match: /FROM instagram_automation_runs/, rows: [runRow()] },
      { match: /UPDATE instagram_automation_runs/, rows: [{ id: '5' }] },
    ])
    const executor: ActionExecutor = { replyComment: vi.fn(), sendMessage: vi.fn() }
    const outcome = await executeRun(query, '5', executor)
    expect(outcome).toEqual({ ok: true, status: 'executed' })
    expect(executor.replyComment).not.toHaveBeenCalled()
  })

  it('refuses an external run while outbound is disabled', async () => {
    delete process.env.INSTAGRAM_ALLOW_OUTBOUND
    const { query } = fakeQuery([
      { match: /FROM instagram_automation_runs/, rows: [runRow({ action_type: 'reply_comment' })] },
    ])
    const executor: ActionExecutor = { replyComment: vi.fn(), sendMessage: vi.fn() }
    const outcome = await executeRun(query, '5', executor)
    expect(outcome.ok).toBe(false)
    expect(outcome.error).toContain('outbound disabled')
    expect(executor.replyComment).not.toHaveBeenCalled()
  })

  it('executes an approved external run when outbound is enabled', async () => {
    process.env.INSTAGRAM_ALLOW_OUTBOUND = 'true'
    const { query } = fakeQuery([
      { match: /FROM instagram_automation_runs/, rows: [runRow({ action_type: 'reply_comment' })] },
      { match: /UPDATE instagram_automation_runs/, rows: [{ id: '5' }] },
    ])
    const executor: ActionExecutor = {
      replyComment: vi.fn(async () => ({ ok: true, data: { id: 'reply-1' } })),
      sendMessage: vi.fn(),
    }
    const outcome = await executeRun(query, '5', executor)
    expect(outcome.ok).toBe(true)
    expect(executor.replyComment).toHaveBeenCalledWith({ commentId: 'c1', message: 'Thanks for asking' })
  })
})
