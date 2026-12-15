/**
 * The database URL this environment may use.
 *
 * The Neon database behind the Meta/WhatsApp event stores is documented as
 * Preview + Development only. Production must not acquire it by accident just
 * because a DATABASE_URL happens to be in scope, so Production resolves to null
 * unless an intentional setup opts in explicitly. A missing value stays inert
 * (the stores resolve to null and the routes fail closed with 503).
 */
export function agencyDatabaseUrl(env: Record<string, string | undefined> = process.env): string | null {
  if (env.VERCEL_ENV === 'production' && env.AGENCY_ALLOW_DATABASE_IN_PRODUCTION !== 'true') return null
  return env.DATABASE_URL || null
}
