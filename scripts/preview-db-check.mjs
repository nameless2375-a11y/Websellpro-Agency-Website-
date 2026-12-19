#!/usr/bin/env node
/**
 * preview-db-check.mjs — READ-ONLY Preview database inspection for the Meta
 * Instagram + WhatsApp integration.
 *
 * WHY THIS SCRIPT EXISTS
 * `vercel env run` (Vercel CLI 66.5.0) requires a literal `--` separator:
 * its parseRunArgs() returns an empty user command without it, producing
 * "No command provided". PowerShell strips `--` when it forwards arguments
 * to npm's vercel.ps1 shim, so the command always fails from PowerShell.
 * Run this check through the batch wrapper, which cmd.exe parses without
 * stripping `--`:
 *
 *     scripts\preview-db-check.cmd
 *
 * The wrapper invokes:
 *     vercel env run -e preview --git-branch meta/instagram-integration -- node scripts/preview-db-check.mjs
 *
 * SAFETY
 * - Read-only: only SELECT / information_schema / pg_indexes queries. It never
 *   writes, and it never runs migrations.
 * - Identity gate BEFORE connecting: the DATABASE_URL host must contain the
 *   expected Preview Neon endpoint fragment (default ep-silent-hall-bigyb3f0,
 *   override with PREVIEW_DB_EXPECTED_HOST). On mismatch it exits 3 without
 *   opening a connection, so a wrong target can never be touched.
 * - Credentials are never printed: only host, database name and role are
 *   reported (migration-guard.mjs parseDatabaseTarget/describeTarget strip
 *   user/password by construction; maskSecrets() sanitises error text).
 *
 * EXIT CODES
 *   0  connected, all migrations applied, no missing tables/indexes
 *   1  connected, but pending migrations / missing objects / orphaned versions
 *   2  usage: DATABASE_URL missing or not a usable PostgreSQL URL
 *   3  identity mismatch: URL is not the expected Preview Neon branch (STOP)
 *   4  connectivity failure (nothing was written)
 */
import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { neon } from '@neondatabase/serverless'
import { parseDatabaseTarget, describeTarget, maskSecrets } from '../src/lib/db/migration-guard.mjs'

export const EXIT_OK = 0
export const EXIT_PENDING_OR_MISSING = 1
export const EXIT_USAGE = 2
export const EXIT_IDENTITY_MISMATCH = 3
export const EXIT_CONNECTIVITY = 4

/** Neon endpoint fragment of the preview/meta/instagram-integration branch. */
export const DEFAULT_EXPECTED_HOST_FRAGMENT = 'ep-silent-hall-bigyb3f0'

const QUERY_TIMEOUT_MS = 15_000

export function resolveExpectedHostFragment(env = process.env) {
  const value = env.PREVIEW_DB_EXPECTED_HOST
  return value && value.trim() ? value.trim() : DEFAULT_EXPECTED_HOST_FRAGMENT
}

export function identityMatches(host, expectedFragment) {
  if (!host || !expectedFragment) return false
  return host.toLowerCase().includes(expectedFragment.toLowerCase())
}

export function exitCodeForInventory(inventory) {
  const { pending, orphaned, missingTables, missingIndexes } = inventory
  return pending.length > 0 ||
    orphaned.length > 0 ||
    missingTables.length > 0 ||
    missingIndexes.length > 0
    ? EXIT_PENDING_OR_MISSING
    : EXIT_OK
}

function withTimeout(promise, ms) {
  let timer
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`query timed out after ${ms}ms`)), ms)
    timer.unref?.()
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

/** Offline expectations read from the migration files (same logic as the apply runner). */
export async function readExpectedSchema(migrationsDir) {
  const files = (await readdir(migrationsDir)).filter((file) => file.endsWith('.sql')).sort()
  const versions = files.map((file) => file.replace(/\.sql$/, ''))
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
  return { versions, expectedTables, expectedIndexes }
}

/**
 * Full read-only inspection. `connect(databaseUrl)` must return a
 * queryFn(text) => Promise<rows>; injectable so tests never touch a network.
 */
export async function runInspection({ databaseUrl, expectedHostFragment, migrationsDir, connect }) {
  if (!databaseUrl) {
    return {
      exit: EXIT_USAGE,
      lines: [
        'DATABASE_URL is not set.',
        'Run this check through scripts\\preview-db-check.cmd so the Vercel CLI injects the',
        'branch-scoped Preview environment (vercel must be logged in: vercel whoami).',
      ],
    }
  }

  const parsed = parseDatabaseTarget(databaseUrl)
  if (!parsed.ok) {
    return {
      exit: EXIT_USAGE,
      lines: [`DATABASE_URL is not a usable PostgreSQL connection string (${parsed.code}).`],
    }
  }

  if (!identityMatches(parsed.host, expectedHostFragment)) {
    return {
      exit: EXIT_IDENTITY_MISMATCH,
      lines: [
        'STOP: this DATABASE_URL does not point at the expected Preview Neon branch.',
        `  host: ${parsed.host}`,
        `  expected fragment: ${expectedHostFragment}`,
        'No connection was attempted and nothing was read. Do not run migrations against this URL.',
      ],
    }
  }

  const { versions, expectedTables, expectedIndexes } = await readExpectedSchema(migrationsDir)
  const query = connect(databaseUrl)

  let identity
  try {
    ;[identity] = await withTimeout(query('SELECT current_database() AS database, current_user AS role'), QUERY_TIMEOUT_MS)
  } catch (error) {
    return {
      exit: EXIT_CONNECTIVITY,
      lines: [
        `Could not connect to the database: ${maskSecrets(String(error?.message ?? error))}.`,
        'Nothing was written.',
      ],
    }
  }

  const lines = [
    `target: ${describeTarget(parsed)}`,
    `server: database "${String(identity?.database ?? 'unknown')}", role "${String(identity?.role ?? 'unknown')}"`,
    `expected fragment: ${expectedHostFragment} — MATCH`,
  ]

  let inventory
  try {
    const tracked = await withTimeout(
      query(`SELECT to_regclass('whatsapp_schema_migrations') IS NOT NULL AS present`),
      QUERY_TIMEOUT_MS,
    )
    const trackingPresent = Boolean(tracked[0]?.present)
    const applied = trackingPresent
      ? (await withTimeout(
          query('SELECT version FROM whatsapp_schema_migrations ORDER BY version'),
          QUERY_TIMEOUT_MS,
        )).map((row) => String(row.version))
      : []
    const pending = versions.filter((version) => !applied.includes(version))
    const orphaned = applied.filter((version) => !versions.includes(version))
    const tables = new Set(
      (
        await withTimeout(
          query(`SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema()`),
          QUERY_TIMEOUT_MS,
        )
      ).map((row) => String(row.table_name)),
    )
    const indexes = new Set(
      (
        await withTimeout(query(`SELECT indexname FROM pg_indexes WHERE schemaname = current_schema()`), QUERY_TIMEOUT_MS)
      ).map((row) => String(row.indexname)),
    )
    inventory = {
      trackingPresent,
      applied,
      pending,
      orphaned,
      missingTables: [...expectedTables].filter((table) => !tables.has(table)).sort(),
      missingIndexes: [...expectedIndexes].filter((index) => !indexes.has(index)).sort(),
    }
  } catch (error) {
    return {
      exit: EXIT_CONNECTIVITY,
      lines: [
        ...lines,
        `Connected, but the schema inventory query failed: ${maskSecrets(String(error?.message ?? error))}.`,
        'Nothing was written.',
      ],
    }
  }

  lines.push(`tracking table: ${inventory.trackingPresent ? 'present' : 'missing'}`)
  lines.push(`applied: ${inventory.applied.length > 0 ? inventory.applied.join(', ') : 'none'}`)
  lines.push(`pending: ${inventory.pending.length > 0 ? inventory.pending.join(', ') : 'none'}`)
  lines.push(`orphaned versions (no file): ${inventory.orphaned.length > 0 ? inventory.orphaned.join(', ') : 'none'}`)
  lines.push(`missing tables: ${inventory.missingTables.length > 0 ? inventory.missingTables.join(', ') : 'none'}`)
  lines.push(`missing indexes: ${inventory.missingIndexes.length > 0 ? inventory.missingIndexes.join(', ') : 'none'}`)

  return { exit: exitCodeForInventory(inventory), lines, inventory }
}

async function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  const result = await runInspection({
    databaseUrl: process.env.DATABASE_URL,
    expectedHostFragment: resolveExpectedHostFragment(),
    migrationsDir: path.join(root, 'db', 'migrations'),
    connect: (databaseUrl) => {
      const sql = neon(databaseUrl)
      return (text) => sql.query(text)
    },
  })
  for (const line of result.lines) console.log(line)
  process.exitCode = result.exit
}

const invokedDirectly =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href
if (invokedDirectly) {
  main().catch((error) => {
    console.error(maskSecrets(String(error?.message ?? error)))
    process.exitCode = EXIT_CONNECTIVITY
  })
}
