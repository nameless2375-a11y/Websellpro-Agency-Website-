import Link from 'next/link'
import ActionButton from '@/components/instagram/action-button'
import RuleForm from '@/components/instagram/rule-form'
import { Card, EmptyState, SectionHeading, StatusPill, formatDateTime } from '@/components/instagram/ui'
import { listRules, listRuns } from '@/lib/instagram/automation'
import { loadDashboardContext } from '@/lib/instagram/dashboard'
import { resolveInstagramQuery } from '@/lib/instagram/token-store'

export const dynamic = 'force-dynamic'

const RUN_TONE = {
  pending_approval: 'warn',
  approved: 'warn',
  executed: 'ok',
  failed: 'error',
  rejected: 'neutral',
  skipped: 'neutral',
} as const

export default async function InstagramAutomationPage() {
  const context = await loadDashboardContext()
  if (!context.databaseConfigured) {
    return <EmptyState title="The analytics database is not configured in this environment" />
  }

  const query = resolveInstagramQuery()
  if (!query) return <EmptyState title="The analytics database is not configured" />

  const rules = await listRules(query)
  const runs = await listRuns(query, { limit: 50 })

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl text-ink">Automation</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Webhook events are matched once per rule. Safe rules record; customer-facing actions wait for
          approval and the outbound switch.
        </p>
      </div>

      <Card>
        <SectionHeading hint="Saved disabled by default">Create a rule</SectionHeading>
        <RuleForm />
      </Card>

      <Card>
        <SectionHeading hint={`${rules.length} rule${rules.length === 1 ? '' : 's'}`}>Rules</SectionHeading>
        {rules.length === 0 ? (
          <EmptyState title="No automation rules yet" />
        ) : (
          <ul className="space-y-3">
            {rules.map((rule) => (
              <li key={rule.id} className="rounded-lg border border-rule bg-paper-sunken p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm text-ink">{rule.name}</span>
                    <StatusPill tone={rule.enabled ? 'ok' : 'neutral'}>
                      {rule.enabled ? 'Enabled' : 'Disabled'}
                    </StatusPill>
                    <StatusPill tone={rule.requiresApproval ? 'warn' : 'neutral'}>
                      {rule.requiresApproval ? 'Approval required' : 'No approval'}
                    </StatusPill>
                  </div>
                  <div className="flex items-center gap-2">
                    <ActionButton
                      endpoint={`/api/admin/instagram/rules/${rule.id}`}
                      method="PATCH"
                      body={{ enabled: !rule.enabled }}
                      label={rule.enabled ? 'Disable' : 'Enable'}
                    />
                    <ActionButton
                      endpoint={`/api/admin/instagram/rules/${rule.id}`}
                      method="DELETE"
                      label="Delete"
                      variant="danger"
                      confirmLabel={`Delete rule "${rule.name}"? Existing run history is kept.`}
                    />
                  </div>
                </div>
                <p className="mt-2 text-xs text-ink-muted">
                  on <span className="text-ink">{rule.eventType}</span> · match{' '}
                  <span className="text-ink">{rule.matchMode}</span>
                  {rule.matchValue ? ` "${rule.matchValue}"` : ''} · action{' '}
                  <span className="text-ink">{rule.actionType}</span>
                  {typeof rule.actionConfig.message === 'string'
                    ? ` "${rule.actionConfig.message}"`
                    : ''}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <SectionHeading hint="Append-only; retries are explicit">Execution history</SectionHeading>
        {runs.length === 0 ? (
          <EmptyState title="No runs yet">
            Runs appear when a subscribed webhook event matches an enabled rule.
          </EmptyState>
        ) : (
          <ul className="space-y-3">
            {runs.map((run) => (
              <li key={run.id} className="rounded-lg border border-rule bg-paper-sunken p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                    <StatusPill tone={RUN_TONE[run.status] ?? 'neutral'}>{run.status}</StatusPill>
                    <span className="text-ink">{run.actionType}</span>
                    <span>event {run.eventType}</span>
                    <span>{formatDateTime(run.createdAt)}</span>
                    <span>attempts {run.attempts}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {run.status === 'pending_approval' ? (
                      <>
                        <ActionButton
                          endpoint={`/api/admin/instagram/runs/${run.id}`}
                          body={{ action: 'approve' }}
                          label="Approve"
                          variant="primary"
                        />
                        <ActionButton
                          endpoint={`/api/admin/instagram/runs/${run.id}`}
                          body={{ action: 'reject' }}
                          label="Reject"
                          variant="danger"
                        />
                      </>
                    ) : null}
                    {run.status === 'approved' ? (
                      <>
                        <ActionButton
                          endpoint={`/api/admin/instagram/runs/${run.id}`}
                          body={{ action: 'execute' }}
                          label="Execute"
                          variant="primary"
                          confirmLabel="Execute this approved action now?"
                        />
                        <ActionButton
                          endpoint={`/api/admin/instagram/runs/${run.id}`}
                          body={{ action: 'reject' }}
                          label="Reject"
                          variant="danger"
                        />
                      </>
                    ) : null}
                    {run.status === 'failed' ? (
                      <ActionButton
                        endpoint={`/api/admin/instagram/runs/${run.id}`}
                        body={{ action: 'retry' }}
                        label="Retry"
                      />
                    ) : null}
                  </div>
                </div>
                {run.error ? <p className="mt-2 text-xs text-signal">{run.error}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <p className="text-xs text-ink-muted">
        Outbound is {context.config.outboundAllowed ? 'enabled' : 'disabled'}. Configure it in{' '}
        <Link href="/instagram/settings" className="text-accent underline">
          Settings
        </Link>
        .
      </p>
    </div>
  )
}
