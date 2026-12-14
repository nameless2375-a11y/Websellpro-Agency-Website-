import Link from 'next/link'
import PublishForm from '@/components/instagram/publish-form'
import { Card, EmptyState, SectionHeading, formatDateTime, formatNumber } from '@/components/instagram/ui'
import { getPublishingLimit } from '@/lib/instagram/api'
import { loadDashboardContext } from '@/lib/instagram/dashboard'
import { resolveInstagramTokenContext } from '@/lib/instagram/token-store'

export const dynamic = 'force-dynamic'

function readLimit(payload: Record<string, unknown> | null): {
  quotaUsage: number | null
  config: Record<string, unknown> | null
} {
  if (!payload || !Array.isArray(payload.data) || payload.data.length === 0) {
    return { quotaUsage: null, config: null }
  }
  const first = payload.data[0]
  if (!first || typeof first !== 'object') return { quotaUsage: null, config: null }
  const entry = first as Record<string, unknown>
  const quota = typeof entry.quota_usage === 'number' ? entry.quota_usage : null
  const config =
    entry.config && typeof entry.config === 'object' && !Array.isArray(entry.config)
      ? (entry.config as Record<string, unknown>)
      : null
  return { quotaUsage: quota, config }
}

export default async function InstagramPublishingPage() {
  const context = await loadDashboardContext()
  if (!context.databaseConfigured || !context.account) {
    return (
      <EmptyState title="No Instagram account is connected">
        Connect an account in <Link href="/instagram/settings" className="text-accent underline">Settings</Link> first.
      </EmptyState>
    )
  }

  let limitPayload: Record<string, unknown> | null = null
  let limitError: string | null = null
  const tokenContext = await resolveInstagramTokenContext()
  if (!tokenContext) {
    limitError = 'Token store unavailable'
  } else {
    const result = await getPublishingLimit(tokenContext.tokenStore, context.account.accountId)
    if (result.ok) limitPayload = result.data
    else
      limitError =
        result.reason === 'not_configured' ? 'Token not configured' : result.message
  }
  const limit = readLimit(limitPayload)

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl text-ink">Publishing</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Two-stage publish (container, then media_publish). Accounts are limited to 100 API-published
          posts per 24 hours; every request here needs an idempotency key.
        </p>
      </div>

      <Card>
        <SectionHeading hint={formatDateTime(context.token?.updatedAt)}>Content publishing limit</SectionHeading>
        {limitError ? (
          <p className="text-xs text-signal">Could not read the limit: {limitError}</p>
        ) : (
          <div className="grid gap-2 text-xs text-ink-muted sm:grid-cols-2">
            <div>
              Quota usage: <span className="text-ink">{formatNumber(limit.quotaUsage)}</span>
            </div>
            <div>
              Config:{' '}
              <span className="text-ink">
                {limit.config ? JSON.stringify(limit.config) : 'Unavailable'}
              </span>
            </div>
          </div>
        )}
      </Card>

      <Card>
        <SectionHeading hint={context.config.outboundAllowed ? 'Outbound enabled' : 'Outbound disabled'}>
          Publish content
        </SectionHeading>
        <PublishForm disabled={!context.config.outboundAllowed} />
      </Card>
    </div>
  )
}
