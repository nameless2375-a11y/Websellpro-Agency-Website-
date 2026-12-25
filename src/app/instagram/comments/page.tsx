import Link from 'next/link'
import ReplyForm from '@/components/instagram/reply-form'
import { Card, EmptyState, SectionHeading, StatusPill, formatDateTime } from '@/components/instagram/ui'
import { loadDashboardContext } from '@/lib/instagram/dashboard'
import { resolveInstagramQuery } from '@/lib/instagram/token-store'

export const dynamic = 'force-dynamic'

interface CommentEvent {
  id: string
  eventType: string
  objectId: string | null
  payload: Record<string, unknown> | null
  receivedAt: string
}

function readPayload(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>
  }
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value) as unknown
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>
      }
    } catch {
      return null
    }
  }
  return null
}

export default async function InstagramCommentsPage() {
  const context = await loadDashboardContext()
  if (!context.databaseConfigured) {
    return <EmptyState title="The analytics database is not configured in this environment" />
  }

  const query = resolveInstagramQuery()
  if (!query) return <EmptyState title="The analytics database is not configured" />

  const rows = await query(
    `SELECT id::text, event_type, object_id, payload, received_at
       FROM instagram_events
      WHERE event_type IN ('comment', 'mention')
      ORDER BY received_at DESC
      LIMIT 50`,
  )

  const events: CommentEvent[] = rows.map((row) => ({
    id: String(row.id ?? ''),
    eventType: String(row.event_type ?? ''),
    objectId: typeof row.object_id === 'string' ? row.object_id : null,
    payload: readPayload(row.payload),
    receivedAt:
      row.received_at instanceof Date ? row.received_at.toISOString() : String(row.received_at ?? ''),
  }))

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl text-ink">Comments and mentions</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Events Meta delivered to the webhook. Replies stay behind the founder approval switch.
        </p>
      </div>

      <Card>
        <SectionHeading hint={`${events.length} recent event${events.length === 1 ? '' : 's'}`}>
          Inbox
        </SectionHeading>
        {events.length === 0 ? (
          <EmptyState title="No comment or mention events yet">
            They appear here once the webhook is subscribed in the{' '}
            <Link href="/instagram/settings" className="text-accent underline">
              Settings
            </Link>{' '}
            page and Meta delivers an event.
          </EmptyState>
        ) : (
          <ul className="space-y-3">
            {events.map((event) => {
              const from = readPayload(event.payload?.from)
              const media = readPayload(event.payload?.media)
              const text = typeof event.payload?.text === 'string' ? event.payload.text : null
              const commentId =
                typeof event.payload?.comment_id === 'string'
                  ? event.payload.comment_id
                  : event.objectId
              return (
                <li key={event.id} className="rounded-lg border border-rule bg-paper-sunken p-4">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                    <StatusPill tone="neutral">{event.eventType}</StatusPill>
                    <span>
                      @{typeof from?.username === 'string' ? from.username : 'unknown author'}
                    </span>
                    <span>{formatDateTime(event.receivedAt)}</span>
                    {media?.id ? <span>media {String(media.id)}</span> : null}
                  </div>
                  <p className="mt-2 text-sm text-ink">{text ?? '(no text)'}</p>
                  {commentId ? (
                    <ReplyForm commentId={commentId} disabled={!context.config.outboundAllowed} />
                  ) : null}
                </li>
              )
            })}
          </ul>
        )}
      </Card>
    </div>
  )
}
