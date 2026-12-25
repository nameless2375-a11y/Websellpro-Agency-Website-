/**
 * Instagram analytics: parsing Meta responses, building snapshots, storing
 * them without duplicates, and recording each collection run.
 *
 * Honesty rules encoded here:
 * - a metric Meta did not return is stored as NULL, never 0;
 * - an explicit 0 from Meta stays 0;
 * - a failed collection is recorded as a failed/partial run with a short
 *   error, never as fresh data;
 * - one row per account/media per UTC day (UNIQUE), so re-syncing updates the
 *   day instead of duplicating it and history is never rewritten across days.
 */
import {
  ACCOUNT_INSIGHT_METRICS,
  MEDIA_INSIGHT_METRICS,
  REEL_INSIGHT_METRICS,
  STORY_INSIGHT_METRICS,
  getAccountInsights,
  getMedia,
  getMediaInsights,
  getProfile,
  type TokenStore,
} from './api'
import type { Query } from './token-store'

export type MetricValue = number | null
export type MetricSet = Record<string, MetricValue>

/** Minimal account-interaction set, retried when Meta rejects one metric in the full request. */
export const CORE_ACCOUNT_METRICS = [
  'reach',
  'views',
  'likes',
  'comments',
  'shares',
  'saves',
  'total_interactions',
] as const

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Accepts finite numbers and numeric strings; everything else is null. */
export function toNumber(value: unknown): MetricValue {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

/**
 * Flattens a Graph insights response into name -> value.
 * Supports both `total_value.value` (account, metric_type=total_value) and
 * `values[0].value` (media). A metric missing from the response is absent
 * from the map; callers store absent as NULL.
 */
export function parseInsightMetrics(payload: unknown): MetricSet {
  const metrics: MetricSet = {}
  if (!isRecord(payload) || !Array.isArray(payload.data)) return metrics

  for (const item of payload.data) {
    if (!isRecord(item) || typeof item.name !== 'string') continue
    const total = isRecord(item.total_value) ? item.total_value.value : undefined
    const first =
      Array.isArray(item.values) && isRecord(item.values[0]) ? item.values[0].value : undefined
    metrics[item.name] = toNumber(total ?? first)
  }
  return metrics
}

export interface ProfileFields {
  username: string | null
  name: string | null
  biography: string | null
  followersCount: MetricValue
  followsCount: MetricValue
  mediaCount: MetricValue
  profilePictureUrl: string | null
  website: string | null
}

const str = (value: unknown): string | null =>
  typeof value === 'string' && value.length > 0 ? value : null

/** Reads the IG User fields without inventing missing ones. */
export function parseProfile(payload: unknown): ProfileFields {
  const data = isRecord(payload) ? payload : {}
  return {
    username: str(data.username),
    name: str(data.name),
    biography: str(data.biography),
    followersCount: toNumber(data.followers_count),
    followsCount: toNumber(data.follows_count),
    mediaCount: toNumber(data.media_count),
    profilePictureUrl: str(data.profile_picture_url),
    website: str(data.website),
  }
}

export interface MediaItem {
  id: string
  caption: string | null
  mediaType: string | null
  mediaProductType: string | null
  permalink: string | null
  timestamp: string | null
  likeCount: MetricValue
  commentsCount: MetricValue
}

export interface MediaPage {
  items: MediaItem[]
  nextAfter: string | null
}

/** Reads one media page and its cursor. */
export function parseMediaPage(payload: unknown): MediaPage {
  const data = isRecord(payload) && Array.isArray(payload.data) ? payload.data : []
  const items: MediaItem[] = []
  for (const item of data) {
    if (!isRecord(item) || typeof item.id !== 'string') continue
    items.push({
      id: item.id,
      caption: str(item.caption),
      mediaType: str(item.media_type),
      mediaProductType: str(item.media_product_type),
      permalink: str(item.permalink),
      timestamp: str(item.timestamp),
      likeCount: toNumber(item.like_count),
      commentsCount: toNumber(item.comments_count),
    })
  }

  let nextAfter: string | null = null
  if (isRecord(payload) && isRecord(payload.paging)) {
    const cursors = payload.paging.cursors
    if (isRecord(cursors)) nextAfter = str(cursors.after)
    if (!nextAfter && typeof payload.paging.next === 'string') {
      try {
        nextAfter = new URL(payload.paging.next).searchParams.get('after')
      } catch {
        nextAfter = null
      }
    }
  }

  return { items, nextAfter }
}

/** Insights metrics valid for a media product type (Meta media insights reference). */
export function mediaInsightMetricsFor(productType: string | null): readonly string[] {
  if (productType === 'STORY') return STORY_INSIGHT_METRICS
  if (productType === 'REELS') return [...MEDIA_INSIGHT_METRICS, ...REEL_INSIGHT_METRICS]
  return MEDIA_INSIGHT_METRICS
}

export function snapshotDate(now: Date): string {
  return now.toISOString().slice(0, 10)
}

export interface AccountSnapshot {
  accountId: string
  date: string
  capturedAt: Date
  profile: ProfileFields
  metrics: MetricSet
  raw: unknown
}

export function buildAccountSnapshot(input: {
  accountId: string
  date: string
  capturedAt: Date
  profile: ProfileFields
  metrics: MetricSet
  raw?: unknown
}): AccountSnapshot {
  return {
    accountId: input.accountId,
    date: input.date,
    capturedAt: input.capturedAt,
    profile: input.profile,
    metrics: input.metrics,
    raw: input.raw ?? { profile: input.profile, metrics: input.metrics },
  }
}

export interface MediaSnapshot {
  accountId: string
  mediaId: string
  date: string
  capturedAt: Date
  media: MediaItem
  metrics: MetricSet
  raw: unknown
}

export function buildMediaSnapshot(input: {
  accountId: string
  date: string
  capturedAt: Date
  media: MediaItem
  metrics: MetricSet
}): MediaSnapshot {
  return {
    accountId: input.accountId,
    mediaId: input.media.id,
    date: input.date,
    capturedAt: input.capturedAt,
    media: input.media,
    metrics: input.metrics,
    raw: { media: input.media, metrics: input.metrics },
  }
}

const ACCOUNT_UPSERT = `
INSERT INTO instagram_account_snapshots
  (account_id, snapshot_date, captured_at, followers_count, follows_count, media_count,
   reach, views, likes, comments, shares, saves, total_interactions, accounts_engaged,
   profile_links_taps, replies, reposts, raw)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18::jsonb)
ON CONFLICT (account_id, snapshot_date) DO UPDATE SET
  captured_at = EXCLUDED.captured_at,
  followers_count = EXCLUDED.followers_count,
  follows_count = EXCLUDED.follows_count,
  media_count = EXCLUDED.media_count,
  reach = EXCLUDED.reach,
  views = EXCLUDED.views,
  likes = EXCLUDED.likes,
  comments = EXCLUDED.comments,
  shares = EXCLUDED.shares,
  saves = EXCLUDED.saves,
  total_interactions = EXCLUDED.total_interactions,
  accounts_engaged = EXCLUDED.accounts_engaged,
  profile_links_taps = EXCLUDED.profile_links_taps,
  replies = EXCLUDED.replies,
  reposts = EXCLUDED.reposts,
  raw = EXCLUDED.raw
`

export async function saveAccountSnapshot(query: Query, snapshot: AccountSnapshot): Promise<void> {
  const m = snapshot.metrics
  await query(ACCOUNT_UPSERT, [
    snapshot.accountId,
    snapshot.date,
    snapshot.capturedAt,
    snapshot.profile.followersCount,
    snapshot.profile.followsCount,
    snapshot.profile.mediaCount,
    m.reach ?? null,
    m.views ?? null,
    m.likes ?? null,
    m.comments ?? null,
    m.shares ?? null,
    m.saves ?? null,
    m.total_interactions ?? null,
    m.accounts_engaged ?? null,
    m.profile_links_taps ?? null,
    m.replies ?? null,
    m.reposts ?? null,
    JSON.stringify(snapshot.raw),
  ])
}

const MEDIA_UPSERT = `
INSERT INTO instagram_media_snapshots
  (account_id, media_id, snapshot_date, captured_at, media_type, media_product_type,
   permalink, caption, like_count, comments_count, reach, views, saved, shares,
   total_interactions, reposts, ig_reels_avg_watch_time, ig_reels_video_view_total_time,
   reels_skip_rate, raw)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20::jsonb)
ON CONFLICT (media_id, snapshot_date) DO UPDATE SET
  captured_at = EXCLUDED.captured_at,
  media_type = EXCLUDED.media_type,
  media_product_type = EXCLUDED.media_product_type,
  permalink = EXCLUDED.permalink,
  caption = EXCLUDED.caption,
  like_count = EXCLUDED.like_count,
  comments_count = EXCLUDED.comments_count,
  reach = EXCLUDED.reach,
  views = EXCLUDED.views,
  saved = EXCLUDED.saved,
  shares = EXCLUDED.shares,
  total_interactions = EXCLUDED.total_interactions,
  reposts = EXCLUDED.reposts,
  ig_reels_avg_watch_time = EXCLUDED.ig_reels_avg_watch_time,
  ig_reels_video_view_total_time = EXCLUDED.ig_reels_video_view_total_time,
  reels_skip_rate = EXCLUDED.reels_skip_rate,
  raw = EXCLUDED.raw
`

export async function saveMediaSnapshot(query: Query, snapshot: MediaSnapshot): Promise<void> {
  const m = snapshot.metrics
  await query(MEDIA_UPSERT, [
    snapshot.accountId,
    snapshot.mediaId,
    snapshot.date,
    snapshot.capturedAt,
    snapshot.media.mediaType,
    snapshot.media.mediaProductType,
    snapshot.media.permalink,
    snapshot.media.caption,
    snapshot.media.likeCount,
    snapshot.media.commentsCount,
    m.reach ?? null,
    m.views ?? null,
    m.saved ?? null,
    m.shares ?? null,
    m.total_interactions ?? null,
    m.reposts ?? null,
    m.ig_reels_avg_watch_time ?? null,
    m.ig_reels_video_view_total_time ?? null,
    m.reels_skip_rate ?? null,
    JSON.stringify(snapshot.raw),
  ])
}

export interface SyncRun {
  id: string
  accountId: string
  startedAt: string
  finishedAt: string | null
  status: string
  accountMetrics: boolean
  mediaMetrics: boolean
  mediaProcessed: number
  error: string | null
}

export function mapSyncRun(row: Record<string, unknown>): SyncRun {
  const iso = (value: unknown): string | null =>
    value instanceof Date ? value.toISOString() : typeof value === 'string' ? value : null
  return {
    id: String(row.id ?? ''),
    accountId: String(row.account_id ?? ''),
    startedAt: iso(row.started_at) ?? '',
    finishedAt: iso(row.finished_at),
    status: String(row.status ?? ''),
    accountMetrics: row.account_metrics === true,
    mediaMetrics: row.media_metrics === true,
    mediaProcessed: Number(row.media_processed ?? 0),
    error: typeof row.error === 'string' ? row.error : null,
  }
}

export async function startSyncRun(
  query: Query,
  accountId: string,
  now = new Date(),
): Promise<string | null> {
  const rows = await query(
    `INSERT INTO instagram_sync_runs (account_id, started_at) VALUES ($1, $2) RETURNING id::text`,
    [accountId, now],
  )
  const id = rows[0]?.id
  return id === undefined || id === null ? null : String(id)
}

export interface SyncRunPatch {
  status: 'success' | 'partial' | 'failed'
  accountMetrics: boolean
  mediaMetrics: boolean
  mediaProcessed: number
  error?: string | null
  finishedAt?: Date
}

export async function finishSyncRun(
  query: Query,
  id: string | null,
  patch: SyncRunPatch,
): Promise<void> {
  if (!id) return
  await query(
    `UPDATE instagram_sync_runs
        SET finished_at = $2, status = $3, account_metrics = $4,
            media_metrics = $5, media_processed = $6, error = $7
      WHERE id = $1::bigint`,
    [
      id,
      patch.finishedAt ?? new Date(),
      patch.status,
      patch.accountMetrics,
      patch.mediaMetrics,
      patch.mediaProcessed,
      patch.error ?? null,
    ],
  )
}

export async function latestSyncRun(query: Query, accountId: string): Promise<SyncRun | null> {
  const rows = await query(
    `SELECT id::text, account_id, started_at, finished_at, status, account_metrics,
            media_metrics, media_processed, error
       FROM instagram_sync_runs
      WHERE account_id = $1
      ORDER BY started_at DESC
      LIMIT 1`,
    [accountId],
  )
  return rows.length > 0 ? mapSyncRun(rows[0]) : null
}

export interface CollectResult {
  ok: boolean
  snapshotDate: string
  accountMetrics: boolean
  mediaMetrics: boolean
  mediaProcessed: number
  errors: string[]
}

export interface CollectDeps {
  accountId: string
  tokenStore: TokenStore
  query: Query
  now?: Date
  mediaLimit?: number
}

/**
 * Collects and stores one day's account + media snapshots.
 * Never throws for Meta failures: they become a failed/partial sync run.
 */
export async function collectAnalytics(deps: CollectDeps): Promise<CollectResult> {
  const now = deps.now ?? new Date()
  const date = snapshotDate(now)
  const errors: string[] = []
  const runId = await startSyncRun(deps.query, deps.accountId, now)

  const finish = async (
    result: Omit<CollectResult, 'snapshotDate'>,
  ): Promise<CollectResult> => {
    const status = result.ok
      ? result.accountMetrics && result.mediaMetrics
        ? 'success'
        : result.accountMetrics || result.mediaMetrics
          ? 'partial'
          : 'failed'
      : 'failed'
    await finishSyncRun(deps.query, runId, {
      status,
      accountMetrics: result.accountMetrics,
      mediaMetrics: result.mediaMetrics,
      mediaProcessed: result.mediaProcessed,
      error: errors.length ? errors.join('; ').slice(0, 500) : null,
      finishedAt: now,
    })
    return { ...result, snapshotDate: date }
  }

  const profileResult = await getProfile(deps.tokenStore, deps.accountId)
  if (!profileResult.ok) {
    errors.push(
      profileResult.reason === 'not_configured'
        ? 'profile: token not configured'
        : `profile: ${profileResult.message}`,
    )
    return finish({ ok: false, accountMetrics: false, mediaMetrics: false, mediaProcessed: 0, errors })
  }
  const profile = parseProfile(profileResult.data)

  let insightResult = await getAccountInsights(deps.tokenStore, deps.accountId, ACCOUNT_INSIGHT_METRICS)
  if (!insightResult.ok) {
    errors.push(
      insightResult.reason === 'not_configured'
        ? 'account insights: token not configured'
        : `account insights (full set): ${insightResult.message}`,
    )
    insightResult = await getAccountInsights(deps.tokenStore, deps.accountId, CORE_ACCOUNT_METRICS)
  }

  const accountMetrics = insightResult.ok
  const metrics = insightResult.ok ? parseInsightMetrics(insightResult.data) : {}
  if (!insightResult.ok) {
    errors.push(
      insightResult.reason === 'not_configured'
        ? 'account insights: token not configured'
        : `account insights (core set): ${insightResult.message}`,
    )
  }

  await saveAccountSnapshot(
    deps.query,
    buildAccountSnapshot({ accountId: deps.accountId, date, capturedAt: now, profile, metrics }),
  )

  const mediaResult = await getMedia(deps.tokenStore, deps.accountId, { limit: deps.mediaLimit ?? 25 })
  if (!mediaResult.ok) {
    errors.push(
      mediaResult.reason === 'not_configured'
        ? 'media: token not configured'
        : `media: ${mediaResult.message}`,
    )
    return finish({ ok: accountMetrics, accountMetrics, mediaMetrics: false, mediaProcessed: 0, errors })
  }

  const page = parseMediaPage(mediaResult.data)
  let mediaProcessed = 0
  let mediaMetrics = false

  for (const item of page.items) {
    const wanted = mediaInsightMetricsFor(item.mediaProductType)
    let itemInsights = await getMediaInsights(deps.tokenStore, deps.accountId, item.id, wanted)
    if (!itemInsights.ok && wanted !== MEDIA_INSIGHT_METRICS) {
      // One unsupported metric fails the whole request; fall back to the base set.
      itemInsights = await getMediaInsights(deps.tokenStore, deps.accountId, item.id, MEDIA_INSIGHT_METRICS)
    }
    if (itemInsights.ok) mediaMetrics = true
    else {
      errors.push(
        itemInsights.reason === 'not_configured'
          ? `media ${item.id}: token not configured`
          : `media ${item.id}: ${itemInsights.message}`,
      )
    }

    await saveMediaSnapshot(
      deps.query,
      buildMediaSnapshot({
        accountId: deps.accountId,
        date,
        capturedAt: now,
        media: item,
        metrics: itemInsights.ok ? parseInsightMetrics(itemInsights.data) : {},
      }),
    )
    mediaProcessed += 1
  }

  return finish({
    ok: accountMetrics || mediaMetrics,
    accountMetrics,
    mediaMetrics,
    mediaProcessed,
    errors,
  })
}

export interface AccountSnapshotRow {
  date: string
  capturedAt: string
  followersCount: MetricValue
  reach: MetricValue
  views: MetricValue
  likes: MetricValue
  comments: MetricValue
  shares: MetricValue
  saves: MetricValue
  totalInteractions: MetricValue
}

export async function accountHistory(
  query: Query,
  accountId: string,
  days: number,
): Promise<AccountSnapshotRow[]> {
  const rows = await query(
    `SELECT snapshot_date::text AS snapshot_date, captured_at, followers_count, reach, views,
            likes, comments, shares, saves, total_interactions
       FROM instagram_account_snapshots
      WHERE account_id = $1 AND snapshot_date >= current_date - $2::int
      ORDER BY snapshot_date ASC`,
    [accountId, days],
  )
  return rows.map((row) => ({
    date: String(row.snapshot_date ?? ''),
    capturedAt: row.captured_at instanceof Date ? row.captured_at.toISOString() : String(row.captured_at ?? ''),
    followersCount: toNumber(row.followers_count),
    reach: toNumber(row.reach),
    views: toNumber(row.views),
    likes: toNumber(row.likes),
    comments: toNumber(row.comments),
    shares: toNumber(row.shares),
    saves: toNumber(row.saves),
    totalInteractions: toNumber(row.total_interactions),
  }))
}

export interface MediaSnapshotRow {
  mediaId: string
  date: string
  mediaType: string | null
  mediaProductType: string | null
  permalink: string | null
  likes: MetricValue
  comments: MetricValue
  reach: MetricValue
  views: MetricValue
  saved: MetricValue
  shares: MetricValue
}

export async function mediaHistory(
  query: Query,
  accountId: string,
  days: number,
  limit = 50,
): Promise<MediaSnapshotRow[]> {
  const rows = await query(
    `SELECT media_id, snapshot_date::text AS snapshot_date, media_type, media_product_type,
            permalink, like_count, comments_count, reach, views, saved, shares
       FROM instagram_media_snapshots
      WHERE account_id = $1 AND snapshot_date >= current_date - $2::int
      ORDER BY snapshot_date DESC, id DESC
      LIMIT $3`,
    [accountId, days, limit],
  )
  return rows.map((row) => ({
    mediaId: String(row.media_id ?? ''),
    date: String(row.snapshot_date ?? ''),
    mediaType: typeof row.media_type === 'string' ? row.media_type : null,
    mediaProductType: typeof row.media_product_type === 'string' ? row.media_product_type : null,
    permalink: typeof row.permalink === 'string' ? row.permalink : null,
    likes: toNumber(row.like_count),
    comments: toNumber(row.comments_count),
    reach: toNumber(row.reach),
    views: toNumber(row.views),
    saved: toNumber(row.saved),
    shares: toNumber(row.shares),
  }))
}

/** Clamps the reporting window to 1..365 days. */
export function parseDays(value: unknown, fallback = 30): number {
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) return fallback
  return Math.min(Math.max(Math.trunc(parsed), 1), 365)
}
