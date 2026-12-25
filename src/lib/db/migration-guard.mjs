// Migration target authorization for the WhatsApp database.
//
// A connection string alone never authorizes a migration: the operator must name
// the target they saw (--target "<database>@<host>") and the environment they are
// migrating (--authorize <env>). Production needs a second explicit flag.
// VERCEL_ENV is used to name the environment, never to infer that a database is safe.
//
// Nothing here returns or prints a password, user or the original connection string.
const POSTGRES = /^postgres(ql)?:\/\//i;

// Neon injects all of these for the same database; if they disagree, the
// environment is ambiguous and a migration must stop.
const NEON_ALIASES = ['POSTGRES_URL', 'POSTGRES_PRISMA_URL', 'POSTGRES_URL_NON_POOLING', 'DATABASE_URL_UNPOOLED'];

/** Parse a PostgreSQL connection string into { ok, host, port, database } or { ok: false, code }.
 *  Credentials are never part of the result. */
export function parseDatabaseTarget(value) {
  if (!value) return { ok: false, code: 'DATABASE_URL_MISSING' };
  const text = String(value);
  if (!POSTGRES.test(text)) return { ok: false, code: 'DATABASE_URL_NOT_POSTGRES' };
  let url;
  try {
    url = new URL(text);
  } catch {
    return { ok: false, code: 'DATABASE_URL_MALFORMED' };
  }
  const host = url.hostname;
  const database = decodeURIComponent(url.pathname.replace(/^\//, ''));
  if (!host || !database) return { ok: false, code: 'DATABASE_URL_MALFORMED' };
  return { ok: true, host, port: url.port || null, database };
}

/** Safe one-line identity for an operator: database and host only. */
export function describeTarget(target) {
  return `database "${target.database}" on host "${target.host}${target.port ? `:${target.port}` : ''}"`;
}

/** The environment this migration process belongs to. Unknown is a first-class answer.
 *  @param {Record<string, string | undefined>} [env] */
export function detectMigrationEnvironment(env = process.env) {
  const vercel = env.VERCEL_ENV;
  if (vercel === 'production' || vercel === 'preview' || vercel === 'development') return vercel;
  if (env.VERCEL) return 'unknown';
  if (env.NODE_ENV === 'production') return 'production';
  return 'development';
}

/** Mask every connection string inside free text (driver errors, logs). */
export function maskSecrets(text) {
  return String(text ?? '').replace(/(postgres(?:ql)?:\/\/)[^\s'"`]*@/gi, '$1***@');
}

const hostKey = (host) => String(host).toLowerCase().replace(/-pooler(?=\.)/, '');

function argument(argv, name) {
  const index = argv.indexOf(`--${name}`);
  if (index >= 0) return argv[index + 1];
  const prefix = `--${name}=`;
  const inline = argv.find((value) => value.startsWith(prefix));
  return inline ? inline.slice(prefix.length) : undefined;
}

/** Decide whether this migration may run.
 *  @param {{ env?: Record<string, string | undefined>, argv?: string[], databaseUrl?: string }} [input]
 *  Returns { ok: true, environment, target } or { ok: false, code, message, environment?, target? }. */
export function authorizeMigration({ env = process.env, argv = [], databaseUrl } = {}) {
  const target = parseDatabaseTarget(databaseUrl);
  if (!target.ok) {
    return { ok: false, code: target.code, message: 'DATABASE_URL is missing or is not a usable PostgreSQL connection string.' };
  }
  const environment = detectMigrationEnvironment(env);
  const expectedTarget = `${target.database}@${target.host.toLowerCase()}`;
  const confirmedTarget = argument(argv, 'target');

  if (!confirmedTarget) {
    return { ok: false, code: 'TARGET_CONFIRMATION_REQUIRED', environment, target, message: `Pass --target "${expectedTarget}" after checking that this is the intended database.` };
  }
  if (confirmedTarget.trim().toLowerCase() !== expectedTarget) {
    return { ok: false, code: 'TARGET_MISMATCH', environment, target, message: `--target does not match DATABASE_URL (expected "${expectedTarget}").` };
  }
  if (environment === 'unknown') {
    return { ok: false, code: 'ENVIRONMENT_UNKNOWN', target, message: 'This runtime does not name its environment. Set VERCEL_ENV, or run from the intended environment.' };
  }

  const authorized = argument(argv, 'authorize');
  if (!authorized) {
    return { ok: false, code: 'AUTHORIZATION_REQUIRED', environment, target, message: `Pass --authorize ${environment} to confirm this is the ${environment} database.` };
  }
  if (authorized !== environment) {
    return { ok: false, code: 'ENVIRONMENT_MISMATCH', environment, target, message: `--authorize ${authorized} does not match the detected environment (${environment}).` };
  }
  if (environment === 'production' && !argv.includes('--allow-production')) {
    return { ok: false, code: 'PRODUCTION_NOT_ALLOWED', environment, target, message: 'Production migrations are refused by default. Re-run with --allow-production only after explicit founder approval.' };
  }

  for (const name of NEON_ALIASES) {
    if (!env[name]) continue;
    const alias = parseDatabaseTarget(env[name]);
    if (!alias.ok) {
      return { ok: false, code: 'DATABASE_ALIAS_UNUSABLE', environment, target, message: `${name} is set but is not a usable PostgreSQL connection string; the environment is ambiguous.` };
    }
    if (hostKey(alias.host) !== hostKey(target.host) || alias.database !== target.database) {
      return { ok: false, code: 'DATABASE_ALIAS_MISMATCH', environment, target, message: `${name} points at a different database than DATABASE_URL; refusing to guess which one is intended.` };
    }
  }

  return { ok: true, environment, target };
}
