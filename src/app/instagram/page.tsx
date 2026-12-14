import Link from 'next/link'
import ActionButton from '@/components/instagram/action-button'
import {
  Card,
  EmptyState,
  Metric,
  Presence,
  SectionHeading,
  StatusPill,
  formatDateTime,
  formatNumber,
} from '@/components/instagram/ui'
import { getProfile } from '@/lib/instagram/api'
import { loadDashboardContext } from '@/lib/instagram/dashboard'
import { resolveInstagramTokenContext } from '@/lib/instagram/token-store'

export const dynamic = 'force-dynamic'

function metricNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

export default async function InstagramOverviewPage() {
  const context = await loadDashboardContext()

  if (!context.databaseConfigured) {
    return (
      <EmptyState title="The analytics database is not configured in this environment">
        Set <code>DATABASE_URL</code> in Vercel (Preview) or the local environment. The dashboard never
        falls back to demo data.
      </EmptyState>
    )
  }

  if (context.databaseError) {
    return (
      <Card>
        <SectionHeading>Database unavailable</SectionHeading>
        <p className="text-sm text-ink-muted">
          The configured database could not be read. Check the connection and try again; no data is
          shown rather than stale or invented data.
        </p>
      </Card>
    )
  }

  const { account, token, lastSync, config } = context

  let profile: Record<string, unknown> | null = null
  let profileError: string | null = null
  if (account) {
    const tokenContext = await resolveInstagramTokenContext()
    if (!tokenContext) {
      profileError = 'Token store unavailable'
    } else {
      const result = await getProfile(tokenContext.tokenStore, account.accountId)
      if (result.ok) profile = result.data
      else
        profileError =
          result.reason === 'not_configured' ? 'Token or encryption key not configured' : result.message
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl text-ink">Connection overview</h2>
          <p className="mt-1 text-sm text-ink-muted">
            Stored state and live configuration. &ldquo;Configured&rdquo; is not &ldquo;verified&rdquo;:
            only a real Meta call proves that.
          </p>
        </div>
        {account ? (
          <ActionButton
            endpoint="/api/admin/instagram/sync"
            label="Sync analytics"
            pendingLabel="Syncing…"
            variant="primary"
          />
        ) : null}
      </div>

      <Card>
        <SectionHeading hint={token?.updatedAt ? `Updated ${formatDateTime(token.updatedAt)}` : undefined}>
          Instagram account
        </SectionHeading>
        {!account || !token ? (
          <EmptyState title="No Instagram account is connected">
            <Link href="/instagram/settings" className="text-accent underline">
              Connect an account
            </Link>{' '}
            or check that <code>DATABASE_URL</code> points at the Preview database.
          </EmptyState>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill tone="ok">Connected</StatusPill>
              <span className="text-sm text-ink">@{profile?.username ? String(profile.username) : token.username}</span>
              <span className="text-xs text-ink-muted">Account ID {token.accountId}</span>
            </div>
            <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Metric label="Followers" value={formatNumber(metricNumber(profile?.followers_count))} />
              <Metric label="Media" value={formatNumber(metricNumber(profile?.media_count))} />
              <Metric label="Token type" value={token.tokenType} hint="Business Integration SUAT" />
              <Metric
                label="Token expiry"
                value={token.expiresAt ? formatDateTime(token.expiresAt) : 'No expiry reported'}
                hint={
                  token.expired === null ? 'Unknown' : token.expired ? 'Expired - reconnect' : 'Not expired'
                }
              />
            </dl>
            {profileError ? (
              <p className="text-xs text-signal">
                Live profile unavailable: {profileError}. Stored values are shown instead.
              </p>
            ) : null}
            {profile ? (
              <p className="text-xs text-ink-muted">
                Live profile read succeeded. Name: {String(profile.name ?? 'not set')} · Biography:{' '}
                {String(profile.biography ?? 'not set')}
              </p>
            ) : null}
          </div>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <SectionHeading hint="Presence only - no secret values">Configuration</SectionHeading>
          <div className="grid gap-2">
            <Presence label="Meta app ID" present={config.appId} />
            <Presence label="Meta app secret" present={config.appSecret} />
            <Presence label="Unified Login config ID" present={config.configId} />
            <Presence label="OAuth redirect URI" present={config.redirectUri} />
            <Presence label="Webhook verify token" present={config.verifyToken} />
            <Presence label="Token encryption key" present={config.encryptionKey} />
            <Presence label="Database" present={config.database} />
            <Presence
              label="Outbound actions"
              present={config.outboundAllowed}
              okLabel="Enabled"
              missingLabel="Disabled"
              missingTone="neutral"
            />
          </div>
          {!config.outboundAllowed ? (
            <p className="mt-3 text-xs text-ink-muted">
              Outbound actions (publish, public replies, DMs) are disabled. They need explicit founder
              approval.
            </p>
          ) : null}
        </Card>

        <Card>
          <SectionHeading>Last analytics sync</SectionHeading>
          {!lastSync ? (
            <EmptyState title="No sync has run yet">
              Run &ldquo;Sync analytics&rdquo; to collect the first snapshot.
            </EmptyState>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <StatusPill
                  tone={
                    lastSync.status === 'success'
                      ? 'ok'
                      : lastSync.status === 'partial'
                        ? 'warn'
                        : lastSync.status === 'running'
                          ? 'neutral'
                          : 'error'
                  }
                >
                  {lastSync.status}
                </StatusPill>
                <span className="text-xs text-ink-muted">Started {formatDateTime(lastSync.startedAt)}</span>
              </div>
              <p className="text-xs text-ink-muted">
                Finished {formatDateTime(lastSync.finishedAt)} · {lastSync.mediaProcessed} media processed ·
                account metrics {lastSync.accountMetrics ? 'collected' : 'not collected'} · media metrics{' '}
                {lastSync.mediaMetrics ? 'collected' : 'not collected'}
              </p>
              {lastSync.error ? <p className="text-xs text-signal">{lastSync.error}</p> : null}
            </div>
          )}
        </Card>
      </div>

      <Card>
        <SectionHeading>Next steps</SectionHeading>
        <ul className="grid gap-2 text-sm text-ink-muted sm:grid-cols-2">
          <li>
            <Link href="/instagram/analytics" className="text-accent underline">
              Analytics
            </Link>{' '}
            - snapshots, history and media performance.
          </li>
          <li>
            <Link href="/instagram/automation" className="text-accent underline">
              Automation
            </Link>{' '}
            - rules, approvals and execution history.
          </li>
          <li>
            <Link href="/instagram/settings" className="text-accent underline">
              Settings
            </Link>{' '}
            - OAuth, webhook subscription and disconnect.
          </li>
          <li>
            <Link href="/instagram/publishing" className="text-accent underline">
              Publishing
            </Link>{' '}
            - container and publish stages with idempotency.
          </li>
        </ul>
      </Card>
    </div>
  )
}
