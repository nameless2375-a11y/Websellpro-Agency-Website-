import Link from 'next/link'
import { Bar, Card, EmptyState, SectionHeading, formatNumber } from '@/components/instagram/ui'
import { mediaHistory } from '@/lib/instagram/analytics'
import { loadDashboardContext } from '@/lib/instagram/dashboard'
import { resolveInstagramQuery } from '@/lib/instagram/token-store'

export const dynamic = 'force-dynamic'

export default async function InstagramMediaPage() {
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

  const media = await mediaHistory(query, context.account.accountId, 365, 100)
  const maxViews = Math.max(0, ...media.map((row) => row.views ?? 0))

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl text-ink">Media library</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Published media as stored by the analytics sync (one row per media per day). The live media
          edge is available at <code>GET /api/instagram/media</code> with the read key.
        </p>
      </div>

      <Card>
        <SectionHeading hint={`${media.length} snapshot${media.length === 1 ? '' : 's'}`}>
          Recent media
        </SectionHeading>
        {media.length === 0 ? (
          <EmptyState title="No media snapshots yet">
            Run an analytics sync from the <Link href="/instagram/analytics" className="text-accent underline">Analytics</Link> page.
          </EmptyState>
        ) : (
          <div className="space-y-5">
            <div className="space-y-2">
              {media.slice(0, 10).map((row) => (
                <Bar
                  key={`${row.mediaId}-${row.date}`}
                  label={`${row.mediaProductType ?? row.mediaType ?? 'UNKNOWN'} · ${row.date}`}
                  value={row.views}
                  max={maxViews}
                />
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {media.map((row) => (
                <div
                  key={`${row.mediaId}-${row.date}`}
                  className="rounded-lg border border-rule bg-paper-sunken p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-ink-muted">
                      {row.mediaProductType ?? row.mediaType ?? 'Unknown type'}
                    </span>
                    <span className="text-xs text-ink-muted">{row.date}</span>
                  </div>
                  <p className="mt-1 truncate font-mono text-xs text-ink">
                    {row.permalink ? (
                      <a href={row.permalink} target="_blank" rel="noopener noreferrer" className="text-accent underline">
                        {row.mediaId}
                      </a>
                    ) : (
                      row.mediaId
                    )}
                  </p>
                  <dl className="mt-3 grid grid-cols-2 gap-1 text-xs text-ink-muted">
                    <div>Likes <span className="text-ink">{formatNumber(row.likes)}</span></div>
                    <div>Comments <span className="text-ink">{formatNumber(row.comments)}</span></div>
                    <div>Reach <span className="text-ink">{formatNumber(row.reach)}</span></div>
                    <div>Views <span className="text-ink">{formatNumber(row.views)}</span></div>
                    <div>Saved <span className="text-ink">{formatNumber(row.saved)}</span></div>
                    <div>Shares <span className="text-ink">{formatNumber(row.shares)}</span></div>
                  </dl>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>
    </div>
  )
}
