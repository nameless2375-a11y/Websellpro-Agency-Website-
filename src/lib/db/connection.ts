/**
 * The database URL this environment may use.
 *
 * Runtime reads prefer DATABASE_RUNTIME_URL (the least-privilege Preview role)
 * and fall back to DATABASE_URL for local development. DATABASE_URL remains
 * the migration/owner credential used by scripts/*.
 *
 * The Neon database behind the Meta/WhatsApp event stores is documented as
 * Preview + Development only. Production must not acquire it by accident just
 * because a database URL happens to be in scope, so Production resolves to null
 * unless an intentional setup opts in explicitly. A missing value stays inert
 * (the stores resolve to null and the routes fail closed with 503).
 */
export function agencyDatabaseUrl(env: Record<string, string | undefined> = process.env): string | null {
  if (env.VERCEL_ENV === 'production' && env.AGENCY_ALLOW_DATABASE_IN_PRODUCTION !== 'true') return null
  return env.DATABASE_RUNTIME_URL || env.DATABASE_URL || null
}
