/**
 * Integration health for the Meta (WhatsApp + Instagram) backend.
 *
 * Read-only and secret-free by construction: it reports whether credentials are
 * configured (presence, never values), whether the database is reachable, event
 * counts and recency, and stored-token expiry. It never selects token material,
 * payloads or account identifiers.
 *
 * "Configured" is not "connected" and not "verified": a stored token with a
 * future expiry is the only connected signal here, and even that is not proof
 * that Meta accepts it. Only a live API call could prove that, and this report
 * makes no such claim.
 */
import { expectedInstagramUsername, metaAppId, metaAppSecret } from '@/lib/instagram/config'
import { whatsappOutboundAllowed } from '@/lib/meta/outbound-auth'
import { agencyDatabaseUrl } from '@/lib/db/connection'

export type ConfiguredState = 'configured' | 'missing'

export interface HealthQuery {
  (text: string): Promise<Record<string, unknown>[]>
}

export interface EventsHealth {
  total: number | null
  last24h: number | null
  lastReceivedAt: string | null
  /** Duplicates are discarded by ON CONFLICT and never recorded. */
  duplicates: 'not_tracked'
}

export interface MetaHealthReport {
  generatedAt: string
  environment: string
  database: { configured: boolean; reachable: boolean }
  encryption: ConfiguredState
  readApiKey: ConfiguredState
  outbound: {
    callerKey: ConfiguredState
    whatsappCredentials: ConfiguredState
  }
  whatsapp: {
    verifyToken: ConfiguredState
    appSecret: ConfiguredState
    outboundAllowed: boolean
    forwarding: 'disabled' | 'ready' | 'misconfigured'
    events: EventsHealth | null
  }
  instagram: {
    appId: ConfiguredState
    appSecret: ConfiguredState
    expectedUsernameConfigured: boolean
    verifyToken: ConfiguredState
    storedAccounts: number | null
    tokenExpiresAt: string | null
    tokenExpired: boolean | null
    events: EventsHealth | null
  }
}

const state = (value: string | undefined): ConfiguredState => (value ? 'configured' : 'missing')

function toIso(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString()
  if (typeof value === 'string' && value) {
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? null : date.toISOString()
  }
  return null
}

function toCount(value: unknown): number | null {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

async function eventsHealth(
  query: HealthQuery,
  table: 'whatsapp_events' | 'instagram_events',
): Promise<EventsHealth> {
  const rows = await query(
    `SELECT count(*)::int AS total,
            count(*) FILTER (WHERE received_at > now() - interval '24 hours')::int AS last_24h,
            max(received_at) AS last_received
       FROM ${table}`,
  )
  const row = rows[0] ?? {}
  return {
    total: toCount(row.total),
    last24h: toCount(row.last_24h),
    lastReceivedAt: toIso(row.last_received),
    duplicates: 'not_tracked',
  }
}

export async function buildMetaHealthReport(
  env: Record<string, string | undefined>,
  query: HealthQuery | null,
  now = new Date(),
): Promise<MetaHealthReport> {
  const forwardingConfigured = Boolean(env.WHATSAPP_FORWARDING_URL)
  const forwardingUsable = (env.WHATSAPP_FORWARDING_SECRET ?? '').length >= 32

  const report: MetaHealthReport = {
    generatedAt: now.toISOString(),
    environment: env.VERCEL_ENV ?? 'unknown',
    database: { configured: Boolean(agencyDatabaseUrl(env)), reachable: false },
    encryption: state(env.META_ENCRYPTION_KEY),
    readApiKey: state(env.META_EVENTS_API_KEY),
    outbound: {
      callerKey: state(env.META_OUTBOUND_API_KEY),
      whatsappCredentials:
        env.META_WHATSAPP_ACCESS_TOKEN && env.META_WHATSAPP_PHONE_NUMBER_ID
          ? 'configured'
          : 'missing',
    },
    whatsapp: {
      verifyToken: state(env.META_WHATSAPP_VERIFY_TOKEN),
      appSecret: state(env.META_APP_SECRET),
      outboundAllowed: whatsappOutboundAllowed(env),
      forwarding: forwardingConfigured ? (forwardingUsable ? 'ready' : 'misconfigured') : 'disabled',
      events: null,
    },
    instagram: {
      appId: state(metaAppId(env)),
      appSecret: state(metaAppSecret(env)),
      expectedUsernameConfigured: Boolean(expectedInstagramUsername(env)),
      verifyToken: state(env.INSTAGRAM_VERIFY_TOKEN),
      storedAccounts: null,
      tokenExpiresAt: null,
      tokenExpired: null,
      events: null,
    },
  }

  if (!query) return report

  try {
    report.whatsapp.events = await eventsHealth(query, 'whatsapp_events')
    report.instagram.events = await eventsHealth(query, 'instagram_events')

    const tokens = await query(
      'SELECT count(*)::int AS accounts, max(expires_at) AS expires_at FROM instagram_tokens',
    )
    const row = tokens[0] ?? {}
    report.instagram.storedAccounts = toCount(row.accounts)
    report.instagram.tokenExpiresAt = toIso(row.expires_at)
    report.instagram.tokenExpired = report.instagram.tokenExpiresAt
      ? new Date(report.instagram.tokenExpiresAt).getTime() <= now.getTime()
      : null
    report.database.reachable = true
  } catch {
    report.database.reachable = false
  }

  return report
}
