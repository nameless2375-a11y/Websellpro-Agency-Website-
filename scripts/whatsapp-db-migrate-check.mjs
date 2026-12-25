#!/usr/bin/env node
/**
 * Read-only entry point for the WhatsApp database migration check.
 *
 * Vercel CLI parses `--check` as one of its own options, so it never reaches the
 * command after `--`. This wrapper establishes check-only mode in-process and
 * then loads the real migration script, so the read-only logic still lives in
 * exactly one place: scripts/whatsapp-db-migrate.mjs.
 *
 * Usage (never paste the connection string; let Vercel inject it):
 *   vercel env run -e preview -- node scripts/whatsapp-db-migrate-check.mjs
 */
if (!process.argv.includes('--check')) process.argv.push('--check')

await import('./whatsapp-db-migrate.mjs')

// whatsapp-db-migrate.mjs always exits inside its --check branch. Reaching this
// line means that branch did not run, so fail closed instead of continuing.
console.error('whatsapp-db-migrate-check: the read-only branch did not run; refusing to continue.')
process.exit(1)
