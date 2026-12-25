/**
 * Meta WhatsApp Cloud API webhook primitives: constant-time credential checks,
 * HMAC signature verification, envelope validation and the deterministic event
 * identity used for deduplication.
 *
 * Pure functions only, so the route handler stays thin and every rule here is
 * unit-testable. Nothing in this file logs, stores or sends customer data.
 */
import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { canonicalJson } from './meta/canonical-json'

export { canonicalJson }

/** Meta webhook bodies are small JSON documents; 1 MiB is generous and bounded. */
export const MAX_WEBHOOK_BODY_BYTES = 1024 * 1024

export type WhatsAppEventType = 'message' | 'status' | 'other'

/** One inbound event, normalised for durable storage. */
export interface NormalisedWhatsAppEvent {
  /** sha256 hex of a stable identity. The durable store MUST enforce it UNIQUE. */
  dedupeKey: string
  eventType: WhatsAppEventType
  /** The webhook change field, e.g. "messages". */
  field: string
  wabaId: string | null
  phoneNumberId: string | null
  /** WhatsApp object id (wamid) for messages and statuses. */
  objectId: string | null
  /** Delivery state for status events (sent, delivered, read, failed). */
  status: string | null
  /** Provider timestamp in epoch seconds, when Meta supplies one. */
  providerTimestamp: number | null
  /** The single event object exactly as Meta sent it, kept for later processing. */
  payload: Record<string, unknown>
}

export type ParseResult = { ok: true; events: NormalisedWhatsAppEvent[] } | { ok: false }

export interface ExpectedWhatsAppAccount {
  wabaId: string
  phoneNumberId: string
}

/**
 * Expected inbound account identifiers from the server environment. Returns
 * null when either is missing/blank so the webhook fails closed.
 */
export function resolveExpectedWhatsAppAccount(
  env: Record<string, string | undefined> = process.env,
): ExpectedWhatsAppAccount | null {
  const wabaId = env.META_WHATSAPP_BUSINESS_ACCOUNT_ID?.trim()
  const phoneNumberId = env.META_WHATSAPP_PHONE_NUMBER_ID?.trim()
  if (!wabaId || !phoneNumberId) return null
  return { wabaId, phoneNumberId }
}

/** True only when every event carries the expected WABA id and phone_number_id. */
export function matchesExpectedWhatsAppAccount(
  events: readonly NormalisedWhatsAppEvent[],
  expected: ExpectedWhatsAppAccount,
): boolean {
  return (
    events.length > 0 &&
    events.every(
      (event) =>
        event.wabaId === expected.wabaId && event.phoneNumberId === expected.phoneNumberId,
    )
  )
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const nonEmptyString = (value: unknown): string | null =>
  typeof value === 'string' && value.length > 0 ? value : null

/** Meta sends epoch seconds as a stringified integer. Anything else is not a timestamp. */
const epochSeconds = (value: unknown): number | null => {
  const text = typeof value === 'number' ? String(value) : typeof value === 'string' ? value : ''
  if (!/^\d{1,12}$/.test(text)) return null
  const parsed = Number(text)
  return Number.isSafeInteger(parsed) ? parsed : null
}

/**
 * JSON with recursively sorted keys, so two payloads that differ only in key
 * order hash to the same identity. Re-exported from ./meta/canonical-json for
 * existing callers.
 */

function eventKey(kind: string, identity: string): string {
  return createHash('sha256').update(`whatsapp:${kind}:${identity}`).digest('hex')
}

/**
 * Constant-time equality for short credentials such as the verify token.
 * Both inputs are hashed first so the comparison is fixed-length and reveals
 * nothing about length or content.
 */
export function constantTimeEqual(a: string, b: string): boolean {
  const left = createHash('sha256').update(a).digest()
  const right = createHash('sha256').update(b).digest()
  return timingSafeEqual(left, right)
}

/**
 * Verifies Meta's `X-Hub-Signature-256: sha256=<hex>` over the exact raw body.
 * The body must be passed unparsed: re-serialising JSON changes the bytes.
 */
export function verifySignature(
  rawBody: Uint8Array,
  header: string | null,
  appSecret: string,
): boolean {
  if (!header) return false
  const match = /^sha256=([0-9a-f]{64})$/i.exec(header.trim())
  if (!match) return false
  const provided = Buffer.from(match[1], 'hex')
  const expected = createHmac('sha256', appSecret).update(rawBody).digest()
  return provided.length === expected.length && timingSafeEqual(provided, expected)
}

function otherEvent(
  field: string,
  wabaId: string | null,
  phoneNumberId: string | null,
  value: Record<string, unknown>,
): NormalisedWhatsAppEvent {
  return {
    dedupeKey: eventKey('other', `${field}:${wabaId ?? ''}:${canonicalJson(value)}`),
    eventType: 'other',
    field,
    wabaId,
    phoneNumberId,
    objectId: null,
    status: null,
    providerTimestamp: null,
    payload: value,
  }
}

/**
 * Validates the WhatsApp Business Account envelope and flattens it into one
 * normalised event per message, per status transition and per unrecognised
 * change. Unknown change fields are stored as `other` rather than dropped, so a
 * retry can never be acknowledged while its content is lost.
 *
 * Returns `{ ok: false }` for anything that is not a well-formed WA webhook:
 * the caller must answer 4xx, never 200.
 */
export function parseWebhookPayload(input: unknown): ParseResult {
  if (!isRecord(input) || input.object !== 'whatsapp_business_account') return { ok: false }
  const entries = input.entry
  if (!Array.isArray(entries) || entries.length === 0) return { ok: false }

  const events: NormalisedWhatsAppEvent[] = []

  for (const entry of entries) {
    if (!isRecord(entry) || !Array.isArray(entry.changes)) return { ok: false }
    const wabaId = nonEmptyString(entry.id)

    for (const change of entry.changes) {
      if (!isRecord(change) || typeof change.field !== 'string' || !isRecord(change.value)) {
        return { ok: false }
      }
      const field = change.field
      const value = change.value
      const phoneNumberId = isRecord(value.metadata)
        ? nonEmptyString(value.metadata.phone_number_id)
        : null

      if (field !== 'messages') {
        events.push(otherEvent(field, wabaId, phoneNumberId, value))
        continue
      }

      let recognised = false

      if (Array.isArray(value.messages)) {
        for (const message of value.messages) {
          if (!isRecord(message)) return { ok: false }
          recognised = true
          const id = nonEmptyString(message.id)
          events.push({
            dedupeKey: id
              ? eventKey('message', id)
              : eventKey('message-raw', canonicalJson(message)),
            eventType: 'message',
            field,
            wabaId,
            phoneNumberId,
            objectId: id,
            status: null,
            providerTimestamp: epochSeconds(message.timestamp),
            payload: message,
          })
        }
      }

      if (Array.isArray(value.statuses)) {
        for (const status of value.statuses) {
          if (!isRecord(status)) return { ok: false }
          recognised = true
          const id = nonEmptyString(status.id)
          const state = nonEmptyString(status.status)
          const timestamp = epochSeconds(status.timestamp)
          // A message gets several status events (sent, delivered, read), so the
          // id alone is not an identity. A retry of the same transition is.
          const identity =
            id && state ? `${id}:${state}:${timestamp ?? ''}` : canonicalJson(status)
          events.push({
            dedupeKey: eventKey('status', identity),
            eventType: 'status',
            field,
            wabaId,
            phoneNumberId,
            objectId: id,
            status: state,
            providerTimestamp: timestamp,
            payload: status,
          })
        }
      }

      if (!recognised) events.push(otherEvent(field, wabaId, phoneNumberId, value))
    }
  }

  return events.length > 0 ? { ok: true, events } : { ok: false }
}
