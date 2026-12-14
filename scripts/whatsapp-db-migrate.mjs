#!/usr/bin/env node
/**
 * Applies db/migrations/*.sql to the WebSellPro WhatsApp Neon database.
 *
 * Usage (never paste the connection string; let Vercel inject it):
 *   vercel env run -e preview -- node scripts/whatsapp-db-migrate.mjs
 *
 * Each file runs once, atomically, and its name is recorded in
 * whatsapp_schema_migrations. The migrations themselves are also idempotent, so a
 * crash mid-run can be retried safely. Prints file names and counts only.
 */
import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { neon } from '@neondatabase/serverless'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const migrationsDir = path.join(root, 'db', 'migrations')

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) {
  console.error('DATABASE_URL is not set. Run: vercel env run -e preview -- node scripts/whatsapp-db-migrate.mjs')
  process.exit(1)
}

const sql = neon(databaseUrl)

await sql.query(`
  CREATE TABLE IF NOT EXISTS whatsapp_schema_migrations (
    version    text PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT now()
  )
`)

const files = (await readdir(migrationsDir)).filter((file) => file.endsWith('.sql')).sort()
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
