import Link from 'next/link'
import ActionButton from '@/components/instagram/action-button'
import {
  Bar,
  Card,
  EmptyState,
  Metric,
  SectionHeading,
  StatusPill,
  formatDate,
  formatDateTime,
  formatNumber,
} from '@/components/instagram/ui'
import { accountHistory, mediaHistory, parseDays } from '@/lib/instagram/analytics'
import { loadDashboardContext } from '@/lib/instagram/dashboard'
import { resolveInstagramQuery } from '@/lib/instagram/token-store'

export const dynamic = 'force-dynamic'

const WINDOWS = [7, 30, 90, 365] as const

export default async function InstagramAnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>
}) {
  const { days: daysParam } = await searchParams
  const days = parseDays(daysParam)
  const context = await loadDashboardContext()

  if (!context.databaseConfigured || !context.account) {
    return (
      <EmptyState title="No Instagram account is connected">
        Connect an account in <Link href="/instagram/settings" className="text-accent underline">Settings</Link> first.
      </EmptyState>
    )
  }

  const query = resolveInstagramQuery()
  if (!query) return <EmptyState title="The analytics database is not configured" />

  const accounts = await accountHistory(query, context.account.accountId, days)
  const media = await mediaHistory(query, context.account.accountId, days)
  const latest = accounts.length > 0 ? accounts[accounts.length - 1] : null
  const maxReach = Math.max(0, ...accounts.map((row) => row.reach ?? 0))
  const lastSync = context.lastSync

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl text-ink">Analytics</h2>
          <p className="mt-1 text-sm text-ink-muted">
            Stored snapshots only. A missing metric is shown as Unavailable, never as zero.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {WINDOWS.map((window) => (
            <Link
              key={window}
              href={`/instagram/analytics?days=${window}`}
              className={`rounded-md border px-3 py-1.5 text-xs ${
                days === window ? 'border-accent text-accent' : 'border-rule text-ink-muted hover:border-accent'
              }`}
            >
              {window}d
            </Link>
          ))}
          <ActionButton endpoint="/api/admin/instagram/sync" label="Sync now" pendingLabel="Syncing…" variant="primary" />
        </div>
      </div>

      <Card>
        <SectionHeading hint={lastSync ? `Last run ${formatDateTime(lastSync.startedAt)}` : undefined}>
          Collection status
        </SectionHeading>
        {!lastSync ? (
          <p className="text-sm text-ink-muted">No sync has run yet.</p>
        ) : (
          <div className="space-y-2">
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
              <span className="text-xs text-ink-muted">
                Finished {formatDateTime(lastSync.finishedAt)} · {lastSync.mediaProcessed} media processed
              </span>
            </div>
            {lastSync.error ? <p className="text-xs text-signal">{lastSync.error}</p> : null}
          </div>
        )}
      </Card>

      {latest ? (
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Metric label="Followers" value={formatNumber(latest.followersCount)} hint={`As of ${latest.date}`} />
          <Metric label="Reach" value={formatNumber(latest.reach)} hint="Latest snapshot" />
          <Metric label="Views" value={formatNumber(latest.views)} hint="Latest snapshot" />
          <Metric label="Interactions" value={formatNumber(latest.totalInteractions)} hint="Latest snapshot" />
        </dl>
      ) : null}

      <Card>
        <SectionHeading hint={`${accounts.length} snapshot${accounts.length === 1 ? '' : 's'}`}>
          Account history
        </SectionHeading>
        {accounts.length === 0 ? (
          <EmptyState title="No account snapshots in this window">
            Run a sync to collect the first snapshot. History is never backfilled with invented data.
          </EmptyState>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              {accounts.slice(-14).map((row) => (
                <Bar key={row.date} label={formatDate(row.date)} value={row.reach} max={maxReach} />
              ))}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="text-ink-muted">
                  <tr>
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 pr-3">Followers</th>
                    <th className="py-2 pr-3">Reach</th>
                    <th className="py-2 pr-3">Views</th>
                    <th className="py-2 pr-3">Likes</th>
                    <th className="py-2 pr-3">Comments</th>
                    <th className="py-2 pr-3">Shares</th>
                    <th className="py-2 pr-3">Saves</th>
                    <th className="py-2">Interactions</th>
                  </tr>
                </thead>
                <tbody>
                  {[...accounts].reverse().map((row) => (
                    <tr key={row.date} className="border-t border-rule">
                      <td className="py-2 pr-3 text-ink">{row.date}</td>
                      <td className="py-2 pr-3">{formatNumber(row.followersCount)}</td>
                      <td className="py-2 pr-3">{formatNumber(row.reach)}</td>
                      <td className="py-2 pr-3">{formatNumber(row.views)}</td>
                      <td className="py-2 pr-3">{formatNumber(row.likes)}</td>
                      <td className="py-2 pr-3">{formatNumber(row.comments)}</td>
                      <td className="py-2 pr-3">{formatNumber(row.shares)}</td>
                      <td className="py-2 pr-3">{formatNumber(row.saves)}</td>
                      <td className="py-2">{formatNumber(row.totalInteractions)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Card>

      <Card>
        <SectionHeading hint="One row per media per day">Media performance</SectionHeading>
        {media.length === 0 ? (
          <EmptyState title="No media snapshots in this window" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="text-ink-muted">
                <tr>
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Media</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3">Likes</th>
                  <th className="py-2 pr-3">Comments</th>
                  <th className="py-2 pr-3">Reach</th>
                  <th className="py-2 pr-3">Views</th>
                  <th className="py-2 pr-3">Saved</th>
                  <th className="py-2">Shares</th>
                </tr>
              </thead>
              <tbody>
                {media.map((row) => (
                  <tr key={`${row.mediaId}-${row.date}`} className="border-t border-rule">
                    <td className="py-2 pr-3 text-ink">{row.date}</td>
                    <td className="py-2 pr-3">
                      {row.permalink ? (
                        <a href={row.permalink} target="_blank" rel="noopener noreferrer" className="text-accent underline">
                          {row.mediaId}
                        </a>
                      ) : (
                        row.mediaId
                      )}
                    </td>
                    <td className="py-2 pr-3">{row.mediaProductType ?? row.mediaType ?? 'Unknown'}</td>
                    <td className="py-2 pr-3">{formatNumber(row.likes)}</td>
                    <td className="py-2 pr-3">{formatNumber(row.comments)}</td>
                    <td className="py-2 pr-3">{formatNumber(row.reach)}</td>
                    <td className="py-2 pr-3">{formatNumber(row.views)}</td>
                    <td className="py-2 pr-3">{formatNumber(row.saved)}</td>
                    <td className="py-2">{formatNumber(row.shares)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}
