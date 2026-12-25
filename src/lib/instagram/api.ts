/**
 * Instagram Graph API client for Unified Login (Business Integration System
 * User Access Token) covering profile, media, insights, publishing, comments,
 * messages and webhook subscription.
 *
 * Every call goes to graph.facebook.com/v27.0 with the Instagram account ID
 * in the path. `/me` is NOT the Instagram account under Unified Login, so no
 * function here calls `/me` except the documented account discovery in
 * `oauth.ts`.
 *
 * Tokens are decrypted server-side only. Error messages never include the
 * access token, the request URL or raw response bodies.
 */
import { decrypt } from '@/lib/meta/crypto'
import { GRAPH_BASE } from './config'

export interface ApiNotConfigured {
  ok: false
  reason: 'not_configured'
}

export interface ApiError {
  ok: false
  reason: 'error'
  status: number
  message: string
  /** Meta error code, when the response was a Graph error envelope. */
  code?: number
  /** True for throttling / transient failures worth retrying later. */
  retryable?: boolean
}

export interface ApiSuccess<T> {
  ok: true
  data: T
}

export type ApiResult<T> = ApiNotConfigured | ApiError | ApiSuccess<T>

/** Token store abstraction: the DB layer loads the encrypted token for an account. */
export interface TokenStore {
  load(accountId: string): Promise<{ encryptedToken: string } | null>
}

interface GraphErrorEnvelope {
  error?: {
    message?: string
    type?: string
    code?: number
    error_subcode?: number
  }
}

const RETRYABLE_CODES = new Set([1, 2, 4, 17, 32, 341, 613])
const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504])

/** Always resolves against the fixed Graph API origin, never an absolute caller URL. */
export function graphUrl(path: string): string {
  return `${GRAPH_BASE}/${path.replace(/^\/+/, '')}`
}

/** Parses a Graph error body without echoing request details or tokens. */
async function graphError(response: Response): Promise<ApiError> {
  let message = `Graph API request failed (HTTP ${response.status})`
  let code: number | undefined
  try {
    const body = (await response.json()) as GraphErrorEnvelope
    if (body.error?.message) message = body.error.message
    if (typeof body.error?.code === 'number') code = body.error.code
  } catch {
    // Non-JSON error body: keep the generic message.
  }
  return {
    ok: false,
    reason: 'error',
    status: response.status,
    message,
    ...(code === undefined ? {} : { code }),
    retryable:
      RETRYABLE_STATUS.has(response.status) || (code !== undefined && RETRYABLE_CODES.has(code)),
  }
}

async function graphRequest<T>(
  path: string,
  accessToken: string,
  init?: RequestInit,
): Promise<ApiResult<T>> {
  let response: Response
  try {
    response = await fetch(graphUrl(path), {
      ...init,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        ...(init?.headers ?? {}),
      },
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    })
  } catch {
    return { ok: false, reason: 'error', status: 0, message: 'Graph API unreachable', retryable: true }
  }

  if (!response.ok) return graphError(response)

  try {
    return { ok: true, data: (await response.json()) as T }
  } catch {
    return { ok: false, reason: 'error', status: response.status, message: 'Malformed Graph API response' }
  }
}

/** Loads and decrypts the token for one account, or reports not configured. */
async function accessTokenFor(
  tokenStore: TokenStore,
  accountId: string,
): Promise<{ ok: true; token: string } | ApiNotConfigured | ApiError> {
  const stored = await tokenStore.load(accountId)
  if (!stored) return { ok: false, reason: 'not_configured' }

  const key = process.env.META_ENCRYPTION_KEY
  if (!key) return { ok: false, reason: 'not_configured' }

  try {
    return { ok: true, token: decrypt(stored.encryptedToken, key) }
  } catch {
    return {
      ok: false,
      reason: 'error',
      status: 503,
      message: 'Stored Instagram token could not be decrypted',
    }
  }
}

type TokenResult = Awaited<ReturnType<typeof accessTokenFor>>

function failed<T>(result: Exclude<TokenResult, { ok: true }>): ApiResult<T> {
  return result
}

function withParams(path: string, params: Record<string, string | undefined>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, value)
  }
  const query = search.toString()
  return query ? `${path}?${query}` : path
}

/** Profile fields supported for Unified Login (IG User reference). */
export const PROFILE_FIELDS =
  'id,username,name,biography,followers_count,follows_count,media_count,profile_picture_url,website'

/** Media fields supported on the IG User media edge. */
export const MEDIA_FIELDS =
  'id,caption,media_type,media_product_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count'

/** Base insights available on FEED posts and REELS. */
export const MEDIA_INSIGHT_METRICS = [
  'likes',
  'comments',
  'reach',
  'saved',
  'shares',
  'total_interactions',
  'views',
  'reposts',
] as const

/** Extra metrics that only Reels accept. */
export const REEL_INSIGHT_METRICS = [
  'ig_reels_avg_watch_time',
  'ig_reels_video_view_total_time',
  'reels_skip_rate',
] as const

/** Story metrics (only readable while the story is live or highlighted). */
export const STORY_INSIGHT_METRICS = [
  'reach',
  'views',
  'shares',
  'replies',
  'total_interactions',
] as const

/** Account-level interaction metrics verified for Unified Login. */
export const ACCOUNT_INSIGHT_METRICS = [
  'reach',
  'views',
  'likes',
  'comments',
  'shares',
  'saves',
  'total_interactions',
  'accounts_engaged',
  'profile_links_taps',
  'replies',
  'reposts',
] as const

/** Retrieve the Instagram account profile. */
export async function getProfile(
  tokenStore: TokenStore,
  accountId: string,
): Promise<ApiResult<Record<string, unknown>>> {
  const auth = await accessTokenFor(tokenStore, accountId)
  if (!auth.ok) return failed(auth)
  return graphRequest(withParams(`/${accountId}`, { fields: PROFILE_FIELDS }), auth.token)
}

/** Retrieve media items for the account. */
export async function getMedia(
  tokenStore: TokenStore,
  accountId: string,
  options?: { limit?: number; after?: string },
): Promise<ApiResult<Record<string, unknown>>> {
  const auth = await accessTokenFor(tokenStore, accountId)
  if (!auth.ok) return failed(auth)
  return graphRequest(
    withParams(`/${accountId}/media`, {
      fields: MEDIA_FIELDS,
      limit: String(options?.limit ?? 25),
      after: options?.after,
    }),
    auth.token,
  )
}

/** Retrieve insights for a media object (metric only; period is lifetime). */
export async function getMediaInsights(
  tokenStore: TokenStore,
  accountId: string,
  mediaId: string,
  metrics: readonly string[],
): Promise<ApiResult<Record<string, unknown>>> {
  const auth = await accessTokenFor(tokenStore, accountId)
  if (!auth.ok) return failed(auth)
  return graphRequest(
    withParams(`/${mediaId}/insights`, { metric: metrics.join(',') }),
    auth.token,
  )
}

/** Retrieve account insights as a daily total for a time range. */
export async function getAccountInsights(
  tokenStore: TokenStore,
  accountId: string,
  metrics: readonly string[],
  options?: { since?: number; until?: number },
): Promise<ApiResult<Record<string, unknown>>> {
  const auth = await accessTokenFor(tokenStore, accountId)
  if (!auth.ok) return failed(auth)
  return graphRequest(
    withParams(`/${accountId}/insights`, {
      metric: metrics.join(','),
      period: 'day',
      metric_type: 'total_value',
      since: options?.since === undefined ? undefined : String(options.since),
      until: options?.until === undefined ? undefined : String(options.until),
    }),
    auth.token,
  )
}

/** How many posts this account may still publish in the 24-hour window. */
export async function getPublishingLimit(
  tokenStore: TokenStore,
  accountId: string,
): Promise<ApiResult<Record<string, unknown>>> {
  const auth = await accessTokenFor(tokenStore, accountId)
  if (!auth.ok) return failed(auth)
  return graphRequest(
    withParams(`/${accountId}/content_publishing_limit`, { fields: 'quota_usage,config' }),
    auth.token,
  )
}

/** Publishing state of a media container. */
export async function getContainerStatus(
  tokenStore: TokenStore,
  accountId: string,
  containerId: string,
): Promise<ApiResult<Record<string, unknown>>> {
  const auth = await accessTokenFor(tokenStore, accountId)
  if (!auth.ok) return failed(auth)
  return graphRequest(withParams(`/${containerId}`, { fields: 'status_code,status' }), auth.token)
}

/** Container parameters accepted by POST /<IG_ID>/media. Unknown keys are rejected. */
const CONTAINER_PARAMS = new Set([
  'image_url',
  'video_url',
  'media_type',
  'caption',
  'alt_text',
  'is_carousel_item',
  'children',
  'cover_url',
  'share_to_feed',
  'thumb_offset',
  'location_id',
  'user_tags',
  'collaborators',
  'audio_name',
  'is_ai_generated',
  'trial_params',
  'upload_type',
])

const MEDIA_TYPES = new Set(['IMAGE', 'VIDEO', 'REELS', 'CAROUSEL', 'STORIES'])

export interface ContainerValidation {
  ok: boolean
  params: Record<string, string>
  error?: string
}

/** Validates and normalises a container payload before it reaches Meta. */
export function validateContainerPayload(payload: Record<string, unknown>): ContainerValidation {
  const params: Record<string, string> = {}
  for (const [key, value] of Object.entries(payload)) {
    if (value === undefined || value === null || value === '') continue
    if (!CONTAINER_PARAMS.has(key)) return { ok: false, params: {}, error: `Unsupported parameter: ${key}` }
    if (typeof value === 'object') {
      params[key] = JSON.stringify(value)
    } else {
      params[key] = String(value)
    }
  }

  if (params.media_type && !MEDIA_TYPES.has(params.media_type)) {
    return { ok: false, params: {}, error: `Unsupported media_type: ${params.media_type}` }
  }
  if (params.media_type === 'CAROUSEL') {
    if (!params.children) return { ok: false, params: {}, error: 'children is required for a carousel' }
  } else if (!params.image_url && !params.video_url) {
    return { ok: false, params: {}, error: 'image_url or video_url is required' }
  }
  if (params.video_url && !params.media_type) {
    return { ok: false, params: {}, error: 'media_type is required for video' }
  }
  // Meta's documented limit is 2200 characters, counted as code points so a
  // multi-byte caption is not rejected early (byte length is not the limit).
  if (params.caption && Array.from(params.caption).length > 2200) {
    return { ok: false, params: {}, error: 'caption exceeds 2200 characters' }
  }

  return { ok: true, params }
}

/** Creates a media container (first stage of publishing). */
export async function publishContainer(
  tokenStore: TokenStore,
  accountId: string,
  payload: Record<string, unknown>,
): Promise<ApiResult<Record<string, unknown>>> {
  const validation = validateContainerPayload(payload)
  if (!validation.ok) {
    return { ok: false, reason: 'error', status: 400, message: validation.error ?? 'Invalid payload' }
  }

  const auth = await accessTokenFor(tokenStore, accountId)
  if (!auth.ok) return failed(auth)
  return graphRequest(`/${accountId}/media`, auth.token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(validation.params),
  })
}

/** Publishes a previously created container (second stage). */
export async function publishMedia(
  tokenStore: TokenStore,
  accountId: string,
  creationId: string,
): Promise<ApiResult<Record<string, unknown>>> {
  const auth = await accessTokenFor(tokenStore, accountId)
  if (!auth.ok) return failed(auth)
  return graphRequest(`/${accountId}/media_publish`, auth.token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ creation_id: creationId }),
  })
}

/** Retrieve comments on a media object. */
export async function getComments(
  tokenStore: TokenStore,
  accountId: string,
  mediaId: string,
  options?: { limit?: number; after?: string },
): Promise<ApiResult<Record<string, unknown>>> {
  const auth = await accessTokenFor(tokenStore, accountId)
  if (!auth.ok) return failed(auth)
  return graphRequest(
    withParams(`/${mediaId}/comments`, {
      fields: 'id,text,timestamp,username,like_count,replies{id,text,timestamp,username}',
      limit: String(options?.limit ?? 50),
      after: options?.after,
    }),
    auth.token,
  )
}

/** Reply to a comment (public action; route-level approval gates apply). */
export async function replyToComment(
  tokenStore: TokenStore,
  accountId: string,
  commentId: string,
  message: string,
): Promise<ApiResult<Record<string, unknown>>> {
  const auth = await accessTokenFor(tokenStore, accountId)
  if (!auth.ok) return failed(auth)
  return graphRequest(`/${commentId}/replies`, auth.token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message }),
  })
}

/** Hide or unhide a comment. */
export async function setCommentHidden(
  tokenStore: TokenStore,
  accountId: string,
  commentId: string,
  hide: boolean,
): Promise<ApiResult<Record<string, unknown>>> {
  const auth = await accessTokenFor(tokenStore, accountId)
  if (!auth.ok) return failed(auth)
  return graphRequest(`/${commentId}`, auth.token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ hide }),
  })
}

/**
 * Send an Instagram DM. Replies are only allowed inside the messaging window
 * opened by the user's own message (24 hours, up to 7 days for click-to-DM
 * ads), so the recipient must have messaged the account first.
 */
export async function sendMessage(
  tokenStore: TokenStore,
  accountId: string,
  recipientId: string,
  message: string,
): Promise<ApiResult<Record<string, unknown>>> {
  // Meta rejects message text over 1000 UTF-8 bytes; fail locally with a
  // clear error instead of a provider round-trip.
  if (!message || Buffer.byteLength(message, 'utf8') > 1000) {
    return { ok: false, reason: 'error', status: 400, message: 'Message text must be 1-1000 bytes' }
  }
  const auth = await accessTokenFor(tokenStore, accountId)
  if (!auth.ok) return failed(auth)
  return graphRequest(`/${accountId}/messages`, auth.token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ recipient: { id: recipientId }, message: { text: message } }),
  })
}

/** Subscribes this Instagram account to the app's webhook fields. */
export async function subscribeWebhook(
  tokenStore: TokenStore,
  accountId: string,
  fields: readonly string[],
): Promise<ApiResult<Record<string, unknown>>> {
  const auth = await accessTokenFor(tokenStore, accountId)
  if (!auth.ok) return failed(auth)
  return graphRequest(`/${accountId}/subscribed_apps`, auth.token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ subscribed_fields: fields.join(',') }),
  })
}
