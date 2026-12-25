/**
 * Idempotent Instagram publishing, shared by the machine API
 * (POST /api/instagram/publish) and the founder dashboard
 * (POST /api/admin/instagram/publish).
 *
 * The caller is responsible for authentication and for the outbound approval
 * switch; this module owns the idempotency ledger and the two-stage Graph calls.
 * A request is recorded in `instagram_publish_jobs` before Meta is called, so a
 * replay returns the stored container/media id instead of creating a duplicate.
 */
import { publishContainer, publishMedia, type TokenStore } from './api'
import type { Query } from './token-store'

export const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9:_-]{8,128}$/

export interface PublishInput {
  query: Query
  accountId: string
  tokenStore: TokenStore
  idempotencyKey: string
  body: Record<string, unknown>
}

export interface PublishOutcome {
  status: number
  payload: Record<string, unknown>
}

interface PublishJob {
  stage: string
  containerId: string | null
  mediaId: string | null
  status: string
  error: string | null
}

async function findJob(query: Query, key: string): Promise<PublishJob | null> {
  const rows = await query(
    `SELECT stage, container_id, media_id, status, error
       FROM instagram_publish_jobs WHERE idempotency_key = $1`,
    [key],
  )
  if (rows.length === 0) return null
  const row = rows[0]
  return {
    stage: String(row.stage ?? ''),
    containerId: typeof row.container_id === 'string' ? row.container_id : null,
    mediaId: typeof row.media_id === 'string' ? row.media_id : null,
    status: String(row.status ?? ''),
    error: typeof row.error === 'string' ? row.error : null,
  }
}

function replay(job: PublishJob): PublishOutcome {
  return {
    status: 200,
    payload: {
      ok: true,
      replayed: true,
      data: { id: job.status === 'published' ? job.mediaId : job.containerId },
    },
  }
}

function canReplay(job: PublishJob): boolean {
  if (job.stage === 'container') return job.containerId !== null
  return job.status === 'published' && job.mediaId !== null
}

export async function publishIdempotent(input: PublishInput): Promise<PublishOutcome> {
  if (!IDEMPOTENCY_KEY_PATTERN.test(input.idempotencyKey)) {
    return {
      status: 400,
      payload: { ok: false, error: 'Idempotency-Key header (8-128 chars) is required' },
    }
  }

  const { query, accountId, tokenStore, idempotencyKey, body } = input
  const stage = body.creation_id ? 'publish' : 'container'

  const existing = await findJob(query, idempotencyKey)
  if (existing) {
    if (existing.stage !== stage) {
      return { status: 409, payload: { ok: false, error: 'Idempotency-Key was used for another stage' } }
    }
    if (existing.status === 'failed') {
      return {
        status: 409,
        payload: { ok: false, error: `Previous attempt failed: ${existing.error ?? 'unknown error'}` },
      }
    }
    if (!canReplay(existing)) {
      return { status: 409, payload: { ok: false, error: 'Request with this Idempotency-Key is in progress' } }
    }
    return replay(existing)
  }

  const reserved = await query(
    `INSERT INTO instagram_publish_jobs (idempotency_key, account_id, stage, request)
     VALUES ($1, $2, $3, $4::jsonb)
     ON CONFLICT (idempotency_key) DO NOTHING
     RETURNING id::text`,
    [idempotencyKey, accountId, stage, JSON.stringify(body)],
  )
  if (reserved.length === 0) {
    const concurrent = await findJob(query, idempotencyKey)
    if (concurrent && concurrent.stage === stage && concurrent.status !== 'failed' && canReplay(concurrent)) {
      return replay(concurrent)
    }
    return { status: 409, payload: { ok: false, error: 'Request with this Idempotency-Key is in progress' } }
  }
  const jobId = String(reserved[0].id)

  const result =
    stage === 'publish'
      ? await publishMedia(tokenStore, accountId, String(body.creation_id))
      : await publishContainer(tokenStore, accountId, body)

  if (!result.ok) {
    const error = result.reason === 'not_configured' ? 'Token not configured' : result.message
    await query(
      `UPDATE instagram_publish_jobs SET status = 'failed', error = $2, updated_at = now() WHERE id = $1::bigint`,
      [jobId, error.slice(0, 500)],
    )
    return {
      status: result.reason === 'not_configured' ? 503 : result.status || 502,
      payload: { ok: false, error },
    }
  }

  const createdId = typeof result.data.id === 'string' ? result.data.id : null
  if (stage === 'publish') {
    await query(
      `UPDATE instagram_publish_jobs
          SET status = 'published', media_id = $2, response = $3::jsonb, updated_at = now()
        WHERE id = $1::bigint`,
      [jobId, createdId, JSON.stringify(result.data)],
    )
  } else {
    await query(
      `UPDATE instagram_publish_jobs
          SET container_id = $2, response = $3::jsonb, updated_at = now()
        WHERE id = $1::bigint`,
      [jobId, createdId, JSON.stringify(result.data)],
    )
  }

  return { status: 200, payload: { ok: true, data: result.data } }
}
