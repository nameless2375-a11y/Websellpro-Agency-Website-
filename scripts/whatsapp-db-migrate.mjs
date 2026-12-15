#!/usr/bin/env node
/**
 * Applies db/migrations/*.sql to the WebSellPro WhatsApp Neon database.
 *
 * Usage (never paste the connection string; let Vercel inject it):
 *   --check  read-only: print the target database, tracked versions, pending
 *            files and missing tables/indexes. Writes nothing.
 *            vercel env run -e preview -- node scripts/whatsapp-db-migrate.mjs --check
 *   (none)   apply pending migrations. Founder approval required, plus:
 *            --authorize preview --target "<database>@<host>"
 *            (Production is refused unless --allow-production is also passed.)
 *            vercel env run -e preview -- node scripts/whatsapp-db-migrate.mjs --authorize preview --target "<database>@<host>"
 *
 * Each file runs once, atomically, and its name is recorded in
 * whatsapp_schema_migrations. The migrations themselves are also idempotent, so a
 * crash mid-run can be retried safely. Prints file names and counts only; never
 * the connection string, host or credentials.
 */
import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { neon } from '@neondatabase/serverless'
import { authorizeMigration, describeTarget } from '../src/lib/db/migration-guard.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const migrationsDir = path.join(root, 'db', 'migrations')
const checkOnly = process.argv.includes('--check')

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) {
  console.error(
    `DATABASE_URL is not set. Run: vercel env run -e preview -- node scripts/whatsapp-db-migrate.mjs${checkOnly ? ' --check' : ''}`,
  )
  process.exit(1)
}

// --check is read-only, so it needs no write authorization. An applying run does:
// the operator must name the target and the environment, and Production needs
// --allow-production on top. VERCEL_ENV alone never authorizes a migration.
if (!checkOnly) {
  const authorization = authorizeMigration({ env: process.env, argv: process.argv.slice(2), databaseUrl })
  if (!authorization.ok) {
    console.error(`refusing to migrate: ${authorization.message}`)
    process.exit(2)
  }
  console.log(`environment: ${authorization.environment}`)
  console.log(`target: ${describeTarget(authorization.target)}`)
}

const sql = neon(databaseUrl)
const files = (await readdir(migrationsDir)).filter((file) => file.endsWith('.sql')).sort()
const versions = files.map((file) => file.replace(/\.sql$/, ''))

// Expectations read offline from the migration files themselves.
const expectedTables = new Set()
const expectedIndexes = new Set()
for (const file of files) {
  const text = await readFile(path.join(migrationsDir, file), 'utf8')
  for (const match of text.matchAll(/CREATE TABLE IF NOT EXISTS\s+([a-z_][a-z0-9_]*)/gi)) {
    expectedTables.add(match[1])
  }
  for (const match of text.matchAll(/CREATE INDEX IF NOT EXISTS\s+([a-z_][a-z0-9_]*)/gi)) {
    expectedIndexes.add(match[1])
  }
}

// Target identity first: the operator must be able to see which database this
// is before approving a write. Database and role names only, never the host.
let identity
try {
  ;[identity] = await sql.query('SELECT current_database() AS database, current_user AS role')
} catch {
  console.error('Could not connect to the database. Check DATABASE_URL and network access; nothing was written.')
  process.exit(1)
}
console.log(`target: database "${String(identity?.database ?? 'unknown')}", role "${String(identity?.role ?? 'unknown')}"`)

if (checkOnly) {
  const tracked = await sql.query(
    `SELECT to_regclass('whatsapp_schema_migrations') IS NOT NULL AS present`,
  )
  const trackingPresent = Boolean(tracked[0]?.present)

  const applied = trackingPresent
    ? (await sql.query('SELECT version FROM whatsapp_schema_migrations ORDER BY version')).map(
        (row) => String(row.version),
      )
    : []
  const pending = versions.filter((version) => !applied.includes(version))
  const orphaned = applied.filter((version) => !versions.includes(version))

  const tables = new Set(
    (
      await sql.query(
        `SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema()`,
      )
    ).map((row) => String(row.table_name)),
  )
  const indexes = new Set(
    (
      await sql.query(`SELECT indexname FROM pg_indexes WHERE schemaname = current_schema()`)
    ).map((row) => String(row.indexname)),
  )
  const missingTables = [...expectedTables].filter((table) => !tables.has(table)).sort()
  const missingIndexes = [...expectedIndexes].filter((index) => !indexes.has(index)).sort()

  console.log(`tracking table: ${trackingPresent ? 'present' : 'missing'}`)
  console.log(`applied: ${applied.length > 0 ? applied.join(', ') : 'none'}`)
  console.log(`pending: ${pending.length > 0 ? pending.join(', ') : 'none'}`)
  console.log(`orphaned versions (no file): ${orphaned.length > 0 ? orphaned.join(', ') : 'none'}`)
  console.log(`missing tables: ${missingTables.length > 0 ? missingTables.join(', ') : 'none'}`)
  console.log(`missing indexes: ${missingIndexes.length > 0 ? missingIndexes.join(', ') : 'none'}`)

  process.exit(pending.length === 0 && missingTables.length === 0 && missingIndexes.length === 0 ? 0 : 1)
}

await sql.query(`
  CREATE TABLE IF NOT EXISTS whatsapp_schema_migrations (
    version    text PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT now()
  )
`)

let applied = 0

for (const file of files) {
  const version = file.replace(/\.sql$/, '')
  const done = await sql.query('SELECT 1 FROM whatsapp_schema_migrations WHERE version = $1', [version])
  if (done.length > 0) {
    console.log(`skip    ${version} (already applied)`)
    continue
  }

  const text = await readFile(path.join(migrationsDir, file), 'utf8')
  // Convention: statements end with `;` at end of line; full-line `--` comments are dropped.
  const statements = text
    .split(/;[\t ]*(?:\r?\n|$)/)
    .map((chunk) =>
      chunk
        .split(/\r?\n/)
        .filter((line) => !line.trim().startsWith('--'))
        .join('\n')
        .trim(),
    )
    .filter((statement) => statement.length > 0)

  if (statements.length === 0) throw new Error(`migration ${version} has no statements`)

  await sql.transaction([
    ...statements.map((statement) => sql.query(statement)),
    sql.query('INSERT INTO whatsapp_schema_migrations (version) VALUES ($1)', [version]),
  ])
  applied += 1
  console.log(`applied ${version} (${statements.length} statements)`)
}

console.log(`done: ${applied} applied, ${files.length - applied} already present`)
