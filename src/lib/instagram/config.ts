/**
 * Single source of truth for the Instagram/Meta integration configuration.
 *
 * The Meta docs use META_APP_ID / META_APP_SECRET for the Instagram API with
 * Unified Login ("Use your Meta app ID and app secret, not your Instagram app
 * ID and secret."). Older deployments of this project used INSTAGRAM_APP_ID /
 * INSTAGRAM_APP_SECRET, so those names are accepted only as fallbacks. One
 * app has exactly one secret, so OAuth and webhook signature verification
 * read the same resolved value.
 *
 * Server-only: never import this from a client component.
 */

import { agencyDatabaseUrl } from '@/lib/db/connection'

/** Graph API version used by every Instagram call. Meta's current version (2026). */
export const GRAPH_API_VERSION = 'v27.0'
export const GRAPH_ORIGIN = 'https://graph.facebook.com'
export const GRAPH_BASE = `${GRAPH_ORIGIN}/${GRAPH_API_VERSION}`

type Env = Record<string, string | undefined>

/** Meta app id. META_APP_ID wins; INSTAGRAM_APP_ID is the legacy fallback. */
export function metaAppId(env: Env = process.env): string | undefined {
  return env.META_APP_ID || env.INSTAGRAM_APP_ID
}

/** Meta app secret. META_APP_SECRET wins; INSTAGRAM_APP_SECRET is the legacy fallback. */
export function metaAppSecret(env: Env = process.env): string | undefined {
  return env.META_APP_SECRET || env.INSTAGRAM_APP_SECRET
}

/** Unified Login configuration id (not a secret). */
export function instagramConfigId(env: Env = process.env): string | undefined {
  return env.INSTAGRAM_CONFIG_ID
}

/**
 * Normalizes an Instagram username for identity comparison: trims
 * whitespace, drops leading `@` characters, lowercases. Empty result
 * means "no usable username" and never matches.
 */
export function normalizeInstagramUsername(value: string | null | undefined): string {
  if (!value) return ''
  return value.trim().replace(/^@+/, '').trim().toLowerCase()
}

/**
 * The one Instagram account this integration may bind to, normalized.
 * Empty (env missing/blank) is a fail-closed state: no account may be
 * linked or used until the founder configures it.
 */
export function expectedInstagramUsername(env: Env = process.env): string {
  return normalizeInstagramUsername(env.INSTAGRAM_EXPECTED_USERNAME)
}

/**
 * Whether external Instagram actions (publish, public comment replies, DMs)
 * are allowed. Founder approval is required, so this is a hard switch that
 * defaults to off: only the exact value "true" enables anything.
 */
export function outboundAllowed(env: Env = process.env): boolean {
  return env.INSTAGRAM_ALLOW_OUTBOUND === 'true'
}

/** Whether a stored token may be used for live Graph calls in this environment. */
export function liveApiAllowed(env: Env = process.env): boolean {
  return Boolean(agencyDatabaseUrl(env) && env.META_ENCRYPTION_KEY && metaAppId(env))
}

export interface InstagramConfigStatus {
  appId: boolean
  appSecret: boolean
  configId: boolean
  redirectUri: boolean
  expectedUsername: boolean
  verifyToken: boolean
  encryptionKey: boolean
  database: boolean
  outboundAllowed: boolean
}

/** Presence-only configuration report. Never returns a value. */
export function instagramConfigStatus(env: Env = process.env): InstagramConfigStatus {
  return {
    appId: Boolean(metaAppId(env)),
    appSecret: Boolean(metaAppSecret(env)),
    configId: Boolean(instagramConfigId(env)),
    redirectUri: Boolean(env.INSTAGRAM_REDIRECT_URI),
    expectedUsername: Boolean(expectedInstagramUsername(env)),
    verifyToken: Boolean(env.INSTAGRAM_VERIFY_TOKEN),
    encryptionKey: Boolean(env.META_ENCRYPTION_KEY),
    database: Boolean(agencyDatabaseUrl(env)),
    outboundAllowed: outboundAllowed(env),
  }
}
