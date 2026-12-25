import { describe, expect, it } from 'vitest'
import { agencyDatabaseUrl } from './connection'

const URL = 'postgresql://synthetic:synthetic@example.invalid/websellpro'
const RUNTIME_URL = 'postgresql://runtime:synthetic@example.invalid/websellpro'

describe('agencyDatabaseUrl', () => {
  it('returns the configured URL in Preview', () => {
    expect(agencyDatabaseUrl({ VERCEL_ENV: 'preview', DATABASE_URL: URL })).toBe(URL)
  })

  it('prefers DATABASE_RUNTIME_URL over the migration/owner DATABASE_URL', () => {
    expect(
      agencyDatabaseUrl({ VERCEL_ENV: 'preview', DATABASE_URL: URL, DATABASE_RUNTIME_URL: RUNTIME_URL }),
    ).toBe(RUNTIME_URL)
    expect(agencyDatabaseUrl({ DATABASE_URL: URL, DATABASE_RUNTIME_URL: RUNTIME_URL })).toBe(RUNTIME_URL)
  })

  it('falls back to DATABASE_URL when DATABASE_RUNTIME_URL is empty', () => {
    expect(agencyDatabaseUrl({ VERCEL_ENV: 'preview', DATABASE_URL: URL, DATABASE_RUNTIME_URL: '' })).toBe(URL)
  })

  it('returns the configured URL in Development and locally', () => {
    expect(agencyDatabaseUrl({ VERCEL_ENV: 'development', DATABASE_URL: URL })).toBe(URL)
    expect(agencyDatabaseUrl({ DATABASE_URL: URL })).toBe(URL)
  })

  it('returns null when DATABASE_URL is missing', () => {
    expect(agencyDatabaseUrl({ VERCEL_ENV: 'preview' })).toBeNull()
    expect(agencyDatabaseUrl({})).toBeNull()
  })

  it('never acquires a database in Production by accident', () => {
    expect(agencyDatabaseUrl({ VERCEL_ENV: 'production', DATABASE_URL: URL })).toBeNull()
    expect(
      agencyDatabaseUrl({ VERCEL_ENV: 'production', DATABASE_URL: URL, DATABASE_RUNTIME_URL: RUNTIME_URL }),
    ).toBeNull()
  })

  it('allows an intentional Production setup only through the explicit opt-in', () => {
    expect(
      agencyDatabaseUrl({
        VERCEL_ENV: 'production',
        DATABASE_URL: URL,
        AGENCY_ALLOW_DATABASE_IN_PRODUCTION: 'true',
      }),
    ).toBe(URL)
  })

  it('does not treat a non-boolean opt-in as consent', () => {
    expect(
      agencyDatabaseUrl({
        VERCEL_ENV: 'production',
        DATABASE_URL: URL,
        AGENCY_ALLOW_DATABASE_IN_PRODUCTION: '1',
      }),
    ).toBeNull()
  })
})
