/**
 * Instagram webhook primitives: envelope validation and event normalisation
 * with deterministic dedupe identity.
 *
 * Shapes follow Meta's "Instagram webhook notification examples" for Unified
 * Login / Facebook Login for Business:
 * - comment and mention changes arrive in `entry[].changes[]`, with the
 *   comment identified by `value.comment_id` and the media by `value.media_id`;
 * - messaging events arrive in `entry[].messaging[]` (not in `changes`);
 * - `entry.id` is the Instagram professional account id.
 * Older Instagram Login payloads put a single `field`/`value` on the entry and
 * wrapped comments in `value.comments[]`; both shapes are accepted so stored
 * history keeps parsing.
 *
 * Signature verification is handled by the route layer using
 * verifyHmacSha256 from @/lib/meta/signature. Pure functions only - no
 * logging, storage or sending.
 */
import { createHash } from 'node:crypto'
import { constantTimeEqual, verifyHmacSha256 } from '@/lib/meta/signature'
import { canonicalJson } from '@/lib/meta/canonical-json'

const MAX_WEBHOOK_BODY_BYTES = 1024 * 1024

export type InstagramEventType =
  | 'comment'
  | 'mention'
  | 'message'
  | 'message_reaction'
  | 'message_seen'
  | 'message_postback'
  | 'message_referral'
  | 'other'

export interface NormalisedInstagramEvent {
  /** sha256 hex of a stable identity; the store enforces it UNIQUE. */
  dedupeKey: string
  eventType: InstagramEventType
  /** The webhook field, e.g. "comments", "mentions", "messages". */
  field: string
  /** Instagram professional account id associated with the event. */
  accountId: string | null
  /** Object id (comment id, media id, message id, etc.). */
  objectId: string | null
  providerTimestamp: number | null
  /** The single event object exactly as Meta sent it. */
  payload: Record<string, unknown>
}

export type ParseResult =
  | { ok: true; events: NormalisedInstagramEvent[] }
  | { ok: false }

/** True only when every event belongs to the bound Instagram account id. */
export function matchesExpectedInstagramAccount(
  events: readonly NormalisedInstagramEvent[],
  expectedAccountId: string | null | undefined,
): boolean {
  const expected = typeof expectedAccountId === 'string' ? expectedAccountId.trim() : ''
  if (!expected) return false
  return events.length > 0 && events.every((event) => event.accountId === expected)
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const nonEmptyString = (value: unknown): string | null =>
  typeof value === 'string' && value.length > 0 ? value : null

/** Reads the first non-empty string among several candidate paths. */
function firstString(value: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const candidate = nonEmptyString(value[key])
    if (candidate) return candidate
  }
  return null
}

const epochSeconds = (value: unknown): number | null => {
  const text = typeof value === 'number' ? String(value) : typeof value === 'string' ? value : ''
  if (!/^\d{1,14}$/.test(text)) return null
  const parsed = Number(text)
  return Number.isSafeInteger(parsed) ? parsed : null
}

function eventKey(kind: string, identity: string): string {
  return createHash('sha256').update(`instagram:${kind}:${identity}`).digest('hex')
}

function otherEvent(
  field: string,
  accountId: string | null,
  value: Record<string, unknown>,
): NormalisedInstagramEvent {
  return {
    dedupeKey: eventKey('other', `${field}:${accountId ?? ''}:${canonicalJson(value)}`),
    eventType: 'other',
    field,
    accountId,
    objectId: null,
    providerTimestamp: null,
    payload: value,
  }
}

/** Normalises one comment value (Unified Login `comment_id` or legacy `comments[]`). */
function commentEvents(
  field: string,
  accountId: string | null,
  value: Record<string, unknown>,
): NormalisedInstagramEvent[] {
  const id = firstString(value, ['comment_id', 'id'])
  return [
    {
      dedupeKey: id ? eventKey('comment', id) : eventKey('comment-raw', canonicalJson(value)),
      eventType: 'comment',
      field,
      accountId,
      objectId: id,
      providerTimestamp: epochSeconds(value.timestamp) ?? epochSeconds(value.created_at),
      payload: value,
    },
  ]
}

/** Normalises a mention change: media_id and/or comment_id, no array wrapper. */
function mentionEvents(
  field: string,
  accountId: string | null,
  value: Record<string, unknown>,
): NormalisedInstagramEvent[] {
  const id = firstString(value, ['comment_id', 'media_id', 'id'])
  return [
    {
      dedupeKey: id ? eventKey('mention', id) : eventKey('mention-raw', canonicalJson(value)),
      eventType: 'mention',
      field,
      accountId,
      objectId: id,
      providerTimestamp: epochSeconds(value.timestamp),
      payload: value,
    },
  ]
}

/** Normalises one `entry.messaging[]` item by its most specific known shape. */
function messagingEvent(
  accountId: string | null,
  item: Record<string, unknown>,
): NormalisedInstagramEvent {
  const timestamp = epochSeconds(item.timestamp)
  const message = isRecord(item.message) ? item.message : null
  const reaction = isRecord(item.reaction) ? item.reaction : null
  const read = isRecord(item.read) ? item.read : null
  const postback = isRecord(item.postback) ? item.postback : null
  const referral = isRecord(item.referral) ? item.referral : null

  const mid =
    firstString(message ?? {}, ['mid']) ??
    firstString(reaction ?? {}, ['mid']) ??
    firstString(read ?? {}, ['mid']) ??
    firstString(postback ?? {}, ['mid'])

  if (message && mid) {
    return {
      dedupeKey: eventKey('message', mid),
      eventType: 'message',
      field: 'messages',
      accountId,
      objectId: mid,
      providerTimestamp: timestamp,
      payload: item,
    }
  }
  if (reaction && mid) {
    return {
      dedupeKey: eventKey('message-reaction', `${mid}:${String(reaction.action ?? '')}`),
      eventType: 'message_reaction',
      field: 'message_reactions',
      accountId,
      objectId: mid,
      providerTimestamp: timestamp,
      payload: item,
    }
  }
  if (read && mid) {
    return {
      dedupeKey: eventKey('message-seen', mid),
      eventType: 'message_seen',
      field: 'messaging_seen',
      accountId,
      objectId: mid,
      providerTimestamp: timestamp,
      payload: item,
    }
  }
  if (postback && mid) {
    return {
      dedupeKey: eventKey('message-postback', mid),
      eventType: 'message_postback',
      field: 'messaging_postbacks',
      accountId,
      objectId: mid,
      providerTimestamp: timestamp,
      payload: item,
    }
  }
  if (referral) {
    return {
      dedupeKey: eventKey('message-referral', canonicalJson(referral)),
      eventType: 'message_referral',
      field: 'messaging_referrals',
      accountId,
      objectId: firstString(referral, ['ref']),
      providerTimestamp: timestamp,
      payload: item,
    }
  }

  return otherEvent('messaging', accountId, item)
}

/**
 * Validates the Instagram webhook envelope and flattens it into one
 * normalised event per comment, mention, messaging item and unrecognised
 * change. Unknown change fields are stored as `other` rather than dropped.
 *
 * Returns `{ ok: false }` for anything that is not a well-formed webhook:
 * the caller must answer 4xx, never 200.
 */
export function parseInstagramWebhook(input: unknown): ParseResult {
  if (!isRecord(input) || input.object !== 'instagram') return { ok: false }
  const entries = input.entry
  if (!Array.isArray(entries) || entries.length === 0) return { ok: false }

  const events: NormalisedInstagramEvent[] = []

  for (const entry of entries) {
    if (!isRecord(entry)) return { ok: false }
    const accountId = nonEmptyString(entry.id)

    let handled = false

    if (entry.changes !== undefined) {
      if (!Array.isArray(entry.changes)) return { ok: false }
      handled = true
      for (const change of entry.changes) {
        if (!isRecord(change) || typeof change.field !== 'string' || !isRecord(change.value)) {
          return { ok: false }
        }
        const field = change.field
        const value = change.value

        if (Array.isArray(value.comments)) {
          for (const comment of value.comments) {
            if (!isRecord(comment)) return { ok: false }
            events.push(...commentEvents(field, accountId, comment))
          }
        } else if (Array.isArray(value.mentions)) {
          for (const mention of value.mentions) {
            if (!isRecord(mention)) return { ok: false }
            events.push(...mentionEvents(field, accountId, mention))
          }
        } else if (field === 'comments' || field === 'live_comments') {
          events.push(...commentEvents(field, accountId, value))
        } else if (field === 'mentions') {
          events.push(...mentionEvents(field, accountId, value))
        } else {
          events.push(otherEvent(field, accountId, value))
        }
      }
    }

    if (entry.messaging !== undefined) {
      if (!Array.isArray(entry.messaging)) return { ok: false }
      handled = true
      for (const item of entry.messaging) {
        if (!isRecord(item)) return { ok: false }
        events.push(messagingEvent(accountId, item))
      }
    }

    // Legacy Instagram Login: single field/value directly on the entry.
    if (!handled && typeof entry.field === 'string' && isRecord(entry.value)) {
      const field = entry.field
      const value = entry.value
      if (field === 'comments' || field === 'live_comments') {
        events.push(...commentEvents(field, accountId, value))
      } else if (field === 'mentions') {
        events.push(...mentionEvents(field, accountId, value))
      } else {
        events.push(otherEvent(field, accountId, value))
      }
      handled = true
    }

    if (!handled) return { ok: false }
  }

  return events.length > 0 ? { ok: true, events } : { ok: false }
}

export { verifyHmacSha256, MAX_WEBHOOK_BODY_BYTES, constantTimeEqual }
