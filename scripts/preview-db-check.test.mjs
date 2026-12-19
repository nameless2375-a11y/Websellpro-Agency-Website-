import { afterEach, describe, expect, it } from 'vitest'
import { spawnSync } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  DEFAULT_EXPECTED_HOST_FRAGMENT,
  EXIT_CONNECTIVITY,
  EXIT_IDENTITY_MISMATCH,
  EXIT_OK,
  EXIT_PENDING_OR_MISSING,
  EXIT_USAGE,
  exitCodeForInventory,
  identityMatches,
  readExpectedSchema,
  resolveExpectedHostFragment,
  runInspection,
} from './preview-db-check.mjs'

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(scriptDir, '..')
const migrationsDir = path.join(repoRoot, 'db', 'migrations')
const wrapperPath = path.join(scriptDir, 'preview-db-check.cmd')
const checkerPath = path.join(scriptDir, 'preview-db-check.mjs')

const PREVIEW_URL =
  'postgresql://alice:sup3r-s3cr3t@ep-silent-hall-bigyb3f0-pooler.eu-central-1.aws.neon.tech/neondb'
const PRODUCTION_URL =
  'postgresql://bob:other-pw@ep-production-999-pooler.eu-central-1.aws.neon.tech/neondb'

const tempDirs = []
afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

/** queryFn double serving canned rows keyed by query fragment. */
function fakeConnect(rows) {
  const calls = []
  const query = async (text) => {
    calls.push(text)
    for (const [fragment, value] of Object.entries(rows)) {
      if (text.includes(fragment)) return value
    }
    throw new Error(`unexpected query: ${text}`)
  }
  return { connect: () => query, calls }
}

describe('identity helpers', () => {
  it('defaults to the documented Preview Neon endpoint fragment', () => {
    expect(DEFAULT_EXPECTED_HOST_FRAGMENT).toBe('ep-silent-hall-bigyb3f0')
    expect(resolveExpectedHostFragment({})).toBe('ep-silent-hall-bigyb3f0')
  })

  it('honours the PREVIEW_DB_EXPECTED_HOST override', () => {
    expect(resolveExpectedHostFragment({ PREVIEW_DB_EXPECTED_HOST: ' ep-custom-123 ' })).toBe('ep-custom-123')
    expect(resolveExpectedHostFragment({ PREVIEW_DB_EXPECTED_HOST: '   ' })).toBe(DEFAULT_EXPECTED_HOST_FRAGMENT)
  })

  it('matches hosts case-insensitively and rejects empty inputs', () => {
    expect(identityMatches('EP-SILENT-HALL-BIGYB3F0-pooler.eu-central-1.aws.neon.tech', 'ep-silent-hall-bigyb3f0')).toBe(true)
    expect(identityMatches('ep-production-999-pooler.eu-central-1.aws.neon.tech', 'ep-silent-hall-bigyb3f0')).toBe(false)
    expect(identityMatches('', 'ep-silent-hall-bigyb3f0')).toBe(false)
    expect(identityMatches('ep-silent-hall-bigyb3f0', '')).toBe(false)
  })
})

describe('runInspection — usage and identity gates', () => {
  it('exits 2 with guidance when DATABASE_URL is missing', async () => {
    const result = await runInspection({
      databaseUrl: undefined,
      expectedHostFragment: DEFAULT_EXPECTED_HOST_FRAGMENT,
      migrationsDir,
      connect: () => {
        throw new Error('must not connect')
      },
    })
    expect(result.exit).toBe(EXIT_USAGE)
    expect(result.lines.join('\n')).toContain('DATABASE_URL is not set')
    expect(result.lines.join('\n')).toContain('preview-db-check.cmd')
  })

  it('exits 2 for a non-PostgreSQL connection string', async () => {
    const result = await runInspection({
      databaseUrl: 'mysql://user:pass@host/db',
      expectedHostFragment: DEFAULT_EXPECTED_HOST_FRAGMENT,
      migrationsDir,
      connect: () => {
        throw new Error('must not connect')
      },
    })
    expect(result.exit).toBe(EXIT_USAGE)
  })

  it('exits 3 and never connects when the host is not the expected Preview branch', async () => {
    let connected = false
    const result = await runInspection({
      databaseUrl: PRODUCTION_URL,
      expectedHostFragment: DEFAULT_EXPECTED_HOST_FRAGMENT,
      migrationsDir,
      connect: () => {
        connected = true
        return async () => []
      },
    })
    expect(connected).toBe(false)
    expect(result.exit).toBe(EXIT_IDENTITY_MISMATCH)
    const text = result.lines.join('\n')
    expect(text).toContain('STOP')
    expect(text).toContain('ep-production-999-pooler')
    expect(text).not.toContain('other-pw')
  })
})

describe('runInspection — inventory and exit codes', () => {
  it('exits 0 on a fully migrated database', async () => {
    const { versions, expectedTables, expectedIndexes } = await readExpectedSchema(migrationsDir)
    const { connect } = fakeConnect({
      'current_database()': [{ database: 'neondb', role: 'neondb_owner' }],
      'to_regclass': [{ present: true }],
      'FROM whatsapp_schema_migrations': versions.map((version) => ({ version })),
      'information_schema.tables': [...expectedTables].map((table_name) => ({ table_name })),
      'pg_indexes': [...expectedIndexes].map((indexname) => ({ indexname })),
    })
    const result = await runInspection({
      databaseUrl: PREVIEW_URL,
      expectedHostFragment: DEFAULT_EXPECTED_HOST_FRAGMENT,
      migrationsDir,
      connect,
    })
    expect(result.exit).toBe(EXIT_OK)
    const text = result.lines.join('\n')
    expect(text).toContain('pending: none')
    expect(text).toContain('missing tables: none')
    expect(text).toContain('missing indexes: none')
    expect(text).toContain('MATCH')
  })

  it('exits 1 and lists migrations 0005-0009 as pending when only 0001-0004 are applied', async () => {
    const { expectedTables, expectedIndexes } = await readExpectedSchema(migrationsDir)
    const { connect } = fakeConnect({
      'current_database()': [{ database: 'neondb', role: 'neondb_owner' }],
      'to_regclass': [{ present: true }],
      'FROM whatsapp_schema_migrations': ['0001_whatsapp_events', '0002_instagram_events', '0003_instagram_tokens', '0004_instagram_oauth_states'].map((version) => ({ version })),
      'information_schema.tables': [...expectedTables].map((table_name) => ({ table_name })),
      'pg_indexes': [...expectedIndexes].map((indexname) => ({ indexname })),
    })
    const result = await runInspection({
      databaseUrl: PREVIEW_URL,
      expectedHostFragment: DEFAULT_EXPECTED_HOST_FRAGMENT,
      migrationsDir,
      connect,
    })
    expect(result.exit).toBe(EXIT_PENDING_OR_MISSING)
    const text = result.lines.join('\n')
    for (const version of ['0005', '0006', '0007', '0008', '0009']) {
      expect(text).toContain(version)
    }
  })

  it('exits 1 when tables or indexes are missing even if all versions are tracked', async () => {
    const { versions } = await readExpectedSchema(migrationsDir)
    const { connect } = fakeConnect({
      'current_database()': [{ database: 'neondb', role: 'neondb_owner' }],
      'to_regclass': [{ present: true }],
      'FROM whatsapp_schema_migrations': versions.map((version) => ({ version })),
      'information_schema.tables': [],
      'pg_indexes': [],
    })
    const result = await runInspection({
      databaseUrl: PREVIEW_URL,
      expectedHostFragment: DEFAULT_EXPECTED_HOST_FRAGMENT,
      migrationsDir,
      connect,
    })
    expect(result.exit).toBe(EXIT_PENDING_OR_MISSING)
    expect(result.inventory.missingTables.length).toBeGreaterThan(0)
    expect(result.inventory.missingIndexes.length).toBeGreaterThan(0)
  })

  it('exits 1 on orphaned migration records', async () => {
    const { versions, expectedTables, expectedIndexes } = await readExpectedSchema(migrationsDir)
    const { connect } = fakeConnect({
      'current_database()': [{ database: 'neondb', role: 'neondb_owner' }],
      'to_regclass': [{ present: true }],
      'FROM whatsapp_schema_migrations': [...versions, '9999_not_a_file'].map((version) => ({ version })),
      'information_schema.tables': [...expectedTables].map((table_name) => ({ table_name })),
      'pg_indexes': [...expectedIndexes].map((indexname) => ({ indexname })),
    })
    const result = await runInspection({
      databaseUrl: PREVIEW_URL,
      expectedHostFragment: DEFAULT_EXPECTED_HOST_FRAGMENT,
      migrationsDir,
      connect,
    })
    expect(result.exit).toBe(EXIT_PENDING_OR_MISSING)
    expect(result.lines.join('\n')).toContain('9999_not_a_file')
  })

  it('exits 1 when the tracking table itself is missing', async () => {
    const { connect } = fakeConnect({
      'current_database()': [{ database: 'neondb', role: 'neondb_owner' }],
      'to_regclass': [{ present: false }],
      'information_schema.tables': [],
      'pg_indexes': [],
    })
    const result = await runInspection({
      databaseUrl: PREVIEW_URL,
      expectedHostFragment: DEFAULT_EXPECTED_HOST_FRAGMENT,
      migrationsDir,
      connect,
    })
    expect(result.exit).toBe(EXIT_PENDING_OR_MISSING)
    expect(result.lines.join('\n')).toContain('tracking table: missing')
  })

  it('exitCodeForInventory maps each failure kind to 1 and a clean inventory to 0', () => {
    const clean = { pending: [], orphaned: [], missingTables: [], missingIndexes: [] }
    expect(exitCodeForInventory(clean)).toBe(EXIT_OK)
    expect(exitCodeForInventory({ ...clean, pending: ['0005_x'] })).toBe(EXIT_PENDING_OR_MISSING)
    expect(exitCodeForInventory({ ...clean, orphaned: ['9999_x'] })).toBe(EXIT_PENDING_OR_MISSING)
    expect(exitCodeForInventory({ ...clean, missingTables: ['t'] })).toBe(EXIT_PENDING_OR_MISSING)
    expect(exitCodeForInventory({ ...clean, missingIndexes: ['i'] })).toBe(EXIT_PENDING_OR_MISSING)
  })
})

describe('runInspection — connectivity and secret redaction', () => {
  it('exits 4 and redacts credentials when the connection fails', async () => {
    const { connect } = fakeConnect({
      'current_database()': async () => {
        throw new Error(`getaddrinfo ENOTFOUND for ${PREVIEW_URL}`)
      },
    })
    const result = await runInspection({
      databaseUrl: PREVIEW_URL,
      expectedHostFragment: DEFAULT_EXPECTED_HOST_FRAGMENT,
      migrationsDir,
      connect,
    })
    expect(result.exit).toBe(EXIT_CONNECTIVITY)
    const text = result.lines.join('\n')
    expect(text).toContain('Could not connect')
    expect(text).not.toContain('sup3r-s3cr3t')
    expect(text).not.toContain('alice')
  })

  it('never prints the user or password in identity output', async () => {
    const { versions, expectedTables, expectedIndexes } = await readExpectedSchema(migrationsDir)
    const { connect } = fakeConnect({
      'current_database()': [{ database: 'neondb', role: 'neondb_owner' }],
      'to_regclass': [{ present: true }],
      'FROM whatsapp_schema_migrations': versions.map((version) => ({ version })),
      'information_schema.tables': [...expectedTables].map((table_name) => ({ table_name })),
      'pg_indexes': [...expectedIndexes].map((indexname) => ({ indexname })),
    })
    const result = await runInspection({
      databaseUrl: PREVIEW_URL,
      expectedHostFragment: DEFAULT_EXPECTED_HOST_FRAGMENT,
      migrationsDir,
      connect,
    })
    const text = result.lines.join('\n')
    expect(text).not.toContain('sup3r-s3cr3t')
    expect(text).not.toContain('alice')
    expect(text).toContain('ep-silent-hall-bigyb3f0')
    expect(text).toContain('neondb')
  })
})

describe('preview-db-check.cmd wrapper', () => {
  async function writeVercelStub() {
    const dir = await mkdtemp(path.join(tmpdir(), 'vercel-stub-'))
    tempDirs.push(dir)
    const logFile = path.join(dir, 'argv.log')
    await writeFile(
      path.join(dir, 'vercel.cmd'),
      ['@echo off', `echo %* > "${logFile}"`, 'exit /b 0', ''].join('\r\n'),
    )
    return { dir, logFile }
  }

  function runWrapper(env) {
    // Deliberately run from a foreign, unlinked working directory: the wrapper
    // must cd to the repo root itself, exactly like the founder's shell would.
    return spawnSync('cmd.exe', ['/d', '/c', wrapperPath], {
      encoding: 'utf8',
      env: { ...process.env, ...env },
      cwd: tmpdir(),
      timeout: 60_000,
    })
  }

  // Process-spawning tests need generous timeouts: under full-suite parallel
  // load a cmd.exe + batch cold start can exceed vitest's 5s default.
  it(
    'passes the branch-scoped Preview env run command through with the -- separator intact',
    async () => {
      const { dir, logFile } = await writeVercelStub()
      const result = runWrapper({ PATH: `${dir};${process.env.PATH}` })
      expect(result.status).toBe(0)
      const argv = await readFile(logFile, 'utf8')
      expect(argv).toContain('env run')
      expect(argv).toContain('-e preview')
      expect(argv).toContain('--git-branch meta/instagram-integration')
      // The separator must survive — this is the whole point of the wrapper.
      expect(argv).toContain(' -- node ')
      expect(argv).toContain('preview-db-check.mjs')
    },
    120_000,
  )

  it(
    'propagates a nonzero vercel exit code with an actionable message',
    async () => {
      const dir = await mkdtemp(path.join(tmpdir(), 'vercel-stub-fail-'))
      tempDirs.push(dir)
      await writeFile(
        path.join(dir, 'vercel.cmd'),
        ['@echo off', 'echo simulated vercel failure 1>&2', 'exit /b 3', ''].join('\r\n'),
      )
      const result = runWrapper({ PATH: `${dir};${process.env.PATH}` })
      expect(result.status).toBe(3)
      expect(result.stdout).toContain('Identity mismatch')
    },
    120_000,
  )

  it(
    'is reachable from PowerShell without losing the separator (founder flow)',
    async () => {
      const { dir, logFile } = await writeVercelStub()
      const pwsh = process.platform === 'win32' ? 'pwsh.exe' : 'sh'
      const probe = spawnSync('where.exe', ['pwsh'], { encoding: 'utf8' })
      if (probe.status !== 0) return // PowerShell not installed; cmd-level test above covers the contract
      const result = spawnSync(
        pwsh,
        ['-NoProfile', '-NonInteractive', '-Command', `& '${wrapperPath}'`],
        { encoding: 'utf8', env: { ...process.env, PATH: `${dir};${process.env.PATH}` }, cwd: tmpdir(), timeout: 90_000 },
      )
      expect(result.status).toBe(0)
      const argv = await readFile(logFile, 'utf8')
      expect(argv).toContain(' -- node ')
      expect(argv).toContain('--git-branch meta/instagram-integration')
    },
    120_000,
  )
})

describe('preview-db-check.mjs direct execution', () => {
  it(
    'exits 2 when DATABASE_URL is unset',
    () => {
      const env = { ...process.env }
      delete env.DATABASE_URL
      const result = spawnSync(process.execPath, [checkerPath], { encoding: 'utf8', env, timeout: 60_000 })
      expect(result.status).toBe(EXIT_USAGE)
      expect(result.stdout).toContain('DATABASE_URL is not set')
    },
    90_000,
  )

  it(
    'exits 3 without connecting when the URL is not the Preview branch',
    () => {
      const result = spawnSync(process.execPath, [checkerPath], {
        encoding: 'utf8',
        env: { ...process.env, DATABASE_URL: PRODUCTION_URL },
        timeout: 60_000,
      })
      expect(result.status).toBe(EXIT_IDENTITY_MISMATCH)
      expect(result.stdout).toContain('STOP')
    },
    90_000,
  )
})
