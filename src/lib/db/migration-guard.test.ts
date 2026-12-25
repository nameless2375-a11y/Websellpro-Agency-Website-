import { describe, expect, it } from 'vitest'
import {
  authorizeMigration,
  describeTarget,
  detectMigrationEnvironment,
  maskSecrets,
  parseDatabaseTarget,
} from './migration-guard.mjs'

const PREVIEW_URL = 'postgresql://alice:s3cr3t-pw@ep-preview-123-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require'
const PRODUCTION_URL = 'postgresql://bob:other-pw@ep-production-999-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require'

describe('parseDatabaseTarget', () => {
  it('reports a missing value precisely', () => {
    expect(parseDatabaseTarget(undefined)).toMatchObject({ ok: false, code: 'DATABASE_URL_MISSING' })
  })

  it('refuses a non-PostgreSQL spec', () => {
    expect(parseDatabaseTarget('data/waios.db')).toMatchObject({ ok: false, code: 'DATABASE_URL_NOT_POSTGRES' })
  })

  it('refuses malformed PostgreSQL URLs', () => {
    for (const spec of ['postgres://', 'postgres:///no-host', 'postgres://host-only', 'postgres://user:pw@']) {
      expect(parseDatabaseTarget(spec)).toMatchObject({ ok: false, code: 'DATABASE_URL_MALFORMED' })
    }
  })

  it('returns host and database but never credentials', () => {
    const target = parseDatabaseTarget(PREVIEW_URL)
    expect(target).toMatchObject({ ok: true, host: 'ep-preview-123-pooler.eu-central-1.aws.neon.tech', database: 'neondb' })
    expect(JSON.stringify(target)).not.toContain('s3cr3t-pw')
    expect(JSON.stringify(target)).not.toContain('alice')
  })
})

describe('detectMigrationEnvironment', () => {
  it('reads VERCEL_ENV when it is a known environment', () => {
    expect(detectMigrationEnvironment({ VERCEL_ENV: 'preview' })).toBe('preview')
    expect(detectMigrationEnvironment({ VERCEL_ENV: 'production' })).toBe('production')
    expect(detectMigrationEnvironment({ VERCEL_ENV: 'development' })).toBe('development')
  })

  it('treats a plain local shell as development', () => {
    expect(detectMigrationEnvironment({})).toBe('development')
  })

  it('does not guess on a deployed runtime without an environment name', () => {
    expect(detectMigrationEnvironment({ VERCEL: '1' })).toBe('unknown')
  })
})

describe('authorizeMigration', () => {
  const argv = (...args: string[]): string[] => args

  it('requires an explicit target confirmation', () => {
    const decision = authorizeMigration({ env: { VERCEL_ENV: 'preview' }, argv: argv('--authorize', 'preview'), databaseUrl: PREVIEW_URL })
    expect(decision).toMatchObject({ ok: false, code: 'TARGET_CONFIRMATION_REQUIRED' })
  })

  it('refuses a target that does not match the connection string', () => {
    const decision = authorizeMigration({
      env: { VERCEL_ENV: 'preview' },
      argv: argv('--authorize', 'preview', '--target', 'neondb@somewhere-else.example.com'),
      databaseUrl: PREVIEW_URL,
    })
    expect(decision).toMatchObject({ ok: false, code: 'TARGET_MISMATCH' })
  })

  it('refuses Preview without explicit authorization', () => {
    const decision = authorizeMigration({
      env: { VERCEL_ENV: 'preview' },
      argv: argv('--target', 'neondb@ep-preview-123-pooler.eu-central-1.aws.neon.tech'),
      databaseUrl: PREVIEW_URL,
    })
    expect(decision).toMatchObject({ ok: false, code: 'AUTHORIZATION_REQUIRED' })
  })

  it('refuses when the authorization names another environment', () => {
    const decision = authorizeMigration({
      env: { VERCEL_ENV: 'preview' },
      argv: argv('--authorize', 'production', '--target', 'neondb@ep-preview-123-pooler.eu-central-1.aws.neon.tech'),
      databaseUrl: PREVIEW_URL,
    })
    expect(decision).toMatchObject({ ok: false, code: 'ENVIRONMENT_MISMATCH' })
  })

  it('allows an explicitly authorized Preview migration', () => {
    const decision = authorizeMigration({
      env: { VERCEL_ENV: 'preview' },
      argv: argv('--authorize', 'preview', '--target', 'neondb@ep-preview-123-pooler.eu-central-1.aws.neon.tech'),
      databaseUrl: PREVIEW_URL,
    })
    expect(decision).toMatchObject({ ok: true, environment: 'preview' })
    if (decision.ok) expect(describeTarget(decision.target)).toContain('neondb')
  })

  it('refuses Production by default even with a matching target', () => {
    const decision = authorizeMigration({
      env: { VERCEL_ENV: 'production' },
      argv: argv('--authorize', 'production', '--target', 'neondb@ep-production-999-pooler.eu-central-1.aws.neon.tech'),
      databaseUrl: PRODUCTION_URL,
    })
    expect(decision).toMatchObject({ ok: false, code: 'PRODUCTION_NOT_ALLOWED' })
  })

  it('allows Production only with the second explicit flag', () => {
    const decision = authorizeMigration({
      env: { VERCEL_ENV: 'production' },
      argv: argv('--authorize', 'production', '--allow-production', '--target', 'neondb@ep-production-999-pooler.eu-central-1.aws.neon.tech'),
      databaseUrl: PRODUCTION_URL,
    })
    expect(decision).toMatchObject({ ok: true, environment: 'production' })
  })

  it('refuses when the Neon aliases disagree about the database', () => {
    const decision = authorizeMigration({
      env: {
        VERCEL_ENV: 'preview',
        POSTGRES_URL: 'postgresql://x:y@ep-somewhere-else-pooler.eu-central-1.aws.neon.tech/neondb',
      },
      argv: argv('--authorize', 'preview', '--target', 'neondb@ep-preview-123-pooler.eu-central-1.aws.neon.tech'),
      databaseUrl: PREVIEW_URL,
    })
    expect(decision).toMatchObject({ ok: false, code: 'DATABASE_ALIAS_MISMATCH' })
  })

  it('accepts Neon aliases that point at the same database through a different pooler host', () => {
    const decision = authorizeMigration({
      env: {
        VERCEL_ENV: 'preview',
        POSTGRES_URL: 'postgresql://x:y@ep-preview-123-pooler.eu-central-1.aws.neon.tech/neondb',
        POSTGRES_URL_NON_POOLING: 'postgresql://x:y@ep-preview-123.eu-central-1.aws.neon.tech/neondb',
      },
      argv: argv('--authorize', 'preview', '--target', 'neondb@ep-preview-123-pooler.eu-central-1.aws.neon.tech'),
      databaseUrl: PREVIEW_URL,
    })
    expect(decision).toMatchObject({ ok: true })
  })

  it('never puts credentials in a refusal message', () => {
    const decision = authorizeMigration({
      env: { VERCEL_ENV: 'production' },
      argv: argv('--authorize', 'production', '--target', 'neondb@ep-production-999-pooler.eu-central-1.aws.neon.tech'),
      databaseUrl: PRODUCTION_URL,
    })
    expect(decision.ok).toBe(false)
    if (!decision.ok) {
      expect(decision.message).not.toContain('other-pw')
      expect(decision.message).not.toContain('bob')
    }
  })
})

describe('maskSecrets', () => {
  it('masks connection strings inside arbitrary text', () => {
    const text = maskSecrets(`boom ${PREVIEW_URL} and postgres://bob:hunter2@db.example.com/x`)
    expect(text).not.toContain('s3cr3t-pw')
    expect(text).not.toContain('hunter2')
    expect(text).toContain('db.example.com')
  })
})
