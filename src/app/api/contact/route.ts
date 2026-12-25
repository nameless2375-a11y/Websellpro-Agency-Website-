import { createHash } from 'node:crypto'
import { NextResponse } from 'next/server'
import {
  BUSINESS_CATEGORIES,
  CONSENT_VERSION,
  EMAIL,
  LIMITS,
  SERVICES_REQUIRED,
  SUBMISSION_ID,
  normalisePhone,
} from '@/lib/enquiry'
import { checkRateLimit, clientIpKey } from '@/lib/meta/rate-limit'

export const runtime = 'nodejs'
// Upstream gets 8s; the rest is headroom for cold start and the redirect Apps Script answers with.
export const maxDuration = 20

/**
 * Contact form endpoint. Validates on the server, drops bot submissions,
 * rate-limits per IP, then hands the enquiry to a Google Apps Script web app
 * that appends it to the "Website Enquiries" tab of the leads spreadsheet.
 *
 * Server-only env (never NEXT_PUBLIC_, never sent to the browser):
 *   CONTACT_WEBHOOK_URL     the Apps Script web-app /exec URL
 *   CONTACT_WEBHOOK_SECRET  shared secret, checked by the script
 *
 * Success is reported only when the script answers with JSON `{ ok: true, row }`.
 * Apps Script cannot set HTTP status codes or read request headers, so the
 * status line proves nothing: a login page, an "unauthorized" body and a
 * crashed script all arrive as HTTP 200. The secret therefore travels in the
 * POST body, and the reply body is the only thing believed.
 *
 * Idempotency: every enquiry carries a browser-generated submission id. The
 * script refuses to write the same id twice and answers with the existing row,
 * so the browser can retry a slow or failed attempt without creating a second row.
 *
 * Payload keys are a contract with docs/reference/contact-intake.gs.
 */

const WINDOW_MS = 10 * 60 * 1000
const MAX_PER_WINDOW = 5
const SHARED_MAX_PER_WINDOW = 20
const UPSTREAM_TIMEOUT_MS = 8000
// A person cannot read the form and write a message in under this. Bots that post straight
// to the endpoint either omit the timing or send something faster.
const MIN_FILL_MS = 1500
// Defense-in-depth per-instance batch guard: distinct enquiries per IP. The
// shared rate limiter below is the cross-instance cap; these maps only stop a
// single instance turning one visitor's retries into extra sheet rows.
// Retries of one enquiry share an id and must not burn the visitor's allowance,
// so the local limit counts distinct enquiries, not requests.
const hits = new Map<string, Map<string, number>>()
// Enquiries the sheet has already confirmed, so a retry after a slow reply does not
// round-trip again. Same per-instance caveat; the script's own id check is the real guard.
const recorded = new Map<string, number>()

function limited(ip: string, id: string) {
  const now = Date.now()
  // Idle addresses would otherwise stay in memory until the instance is recycled.
  if (hits.size > 500) {
    for (const [addr, ids] of hits) {
      for (const [k, t] of ids) if (now - t >= WINDOW_MS) ids.delete(k)
      if (ids.size === 0) hits.delete(addr)
    }
  }
  const seen = hits.get(ip) ?? new Map<string, number>()
  for (const [k, t] of seen) if (now - t >= WINDOW_MS) seen.delete(k)
  if (!seen.has(id)) seen.set(id, now)
  hits.set(ip, seen)
  return seen.size > MAX_PER_WINDOW
}

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const oneOf = (v: string, list: readonly string[]) => list.includes(v)

const fingerprint = (email: string, message: string) =>
  createHash('sha256').update(`${email.toLowerCase()}\n${message}`).digest('hex')

/** https only, except a local stand-in endpoint during tests. */
function destination(raw: string | undefined) {
  if (!raw) return null
  try {
    const url = new URL(raw)
    const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1'
    return url.protocol === 'https:' || (local && url.protocol === 'http:') ? url : null
  } catch {
    return null
  }
}

/** A browser may only post from the page that served it. Absent Origin (curl, server code) passes to the other checks. */
function sameOrigin(req: Request) {
  const origin = req.headers.get('origin')
  if (!origin) return true
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host')
  try {
    return !!host && new URL(origin).host === host
  } catch {
    return false
  }
}

/**
 * Logs a failure class and the submission id only. The id is random and says nothing
 * about the visitor; it is what lets the founder match a failure to a message the
 * visitor then sent by WhatsApp or email. Never the URL, the secret, the upstream body
 * or anything the visitor typed.
 *
 * Returns a response with the error code in the body so the frontend can classify
 * failures without guessing from HTTP status alone. Status 502 is retained for
 * all delivery/upstream failures to preserve existing API contract.
 */
function failed(kind: string, id: string) {
  console.error(`[contact] delivery failed: ${kind} id=${id}`)
  return NextResponse.json({ error: 'delivery_failed', code: kind }, { status: 502 })
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: 'forbidden' }, { status: 403 })
  // A genuine enquiry is a few KB (message <= 5000 chars). Refuse anything large before parsing it.
  if (Number(req.headers.get('content-length') ?? 0) > 20_000) {
    return NextResponse.json({ error: 'too_large' }, { status: 413 })
  }

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'invalid' }, { status: 400 })
  }
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'invalid' }, { status: 400 })

  // Honeypot: real people never see this field. Pretend success so bots learn nothing.
  if (str(body.website, 200)) return NextResponse.json({ ok: true })
  const submissionId = str(body.submissionId, 20)
  // An empty or malformed payload with no submission id is invalid, not a quiet success.
  if (!submissionId) return NextResponse.json({ error: 'invalid' }, { status: 400 })
  // Too fast to be a person, or no timing at all: same quiet treatment.
  const elapsed = typeof body.elapsedMs === 'number' ? body.elapsedMs : NaN
  if (!(elapsed >= MIN_FILL_MS)) return NextResponse.json({ ok: true })

  const ip = clientIpKey(req.headers)
  const sharedLimit = await checkRateLimit(`contact:${ip}`, SHARED_MAX_PER_WINDOW, WINDOW_MS)
  if (sharedLimit.unavailable) {
    return NextResponse.json({ error: 'rate_limit_unavailable' }, { status: 503 })
  }
  if (sharedLimit.limited) return NextResponse.json({ error: 'rate_limited' }, { status: 429 })
  if (limited(ip, submissionId)) return NextResponse.json({ error: 'rate_limited' }, { status: 429 })

  const name = str(body.name, LIMITS.name)
  const email = str(body.email, LIMITS.email)
  const phoneRaw = str(body.phone, LIMITS.phone)
  const phone = phoneRaw ? normalisePhone(phoneRaw) : ''
  const businessName = str(body.company, LIMITS.businessName)
  const businessCategory = str(body.category, 60)
  const service = str(body.service, 60)
  const message = str(body.message, LIMITS.message)
  if (
    !SUBMISSION_ID.test(submissionId) ||
    !name ||
    !EMAIL.test(email) ||
    phone === null ||
    message.length < 2 ||
    body.consent !== true ||
    (businessCategory && !oneOf(businessCategory, BUSINESS_CATEGORIES)) ||
    (service && !oneOf(service, SERVICES_REQUIRED))
  ) {
    return NextResponse.json({ error: 'invalid' }, { status: 400 })
  }

  // Attribution is context, not input that can fail the enquiry: bound it and move on.
  const landing = str(body.landingPage, LIMITS.path)
  const attribution = {
    landingPage: landing.startsWith('/') ? landing : '',
    referrer: str(body.referrer, LIMITS.referrer),
    utmSource: str(body.utmSource, LIMITS.utm),
    utmMedium: str(body.utmMedium, LIMITS.utm),
    utmCampaign: str(body.utmCampaign, LIMITS.utm),
  }

  // Fail closed: no destination or no secret means nothing is sent anywhere.
  // Support dual-secret rotation: CONTACT_WEBHOOK_SECRET_NEW takes precedence when configured.
  const url = destination(process.env.CONTACT_WEBHOOK_URL)
  const secret = process.env.CONTACT_WEBHOOK_SECRET_NEW || process.env.CONTACT_WEBHOOK_SECRET
  if (!url || !secret) return NextResponse.json({ error: 'unconfigured' }, { status: 503 })

  const key = fingerprint(email, message)
  const now = Date.now()
  for (const [k, t] of recorded) if (now - t > WINDOW_MS) recorded.delete(k)
  if (recorded.has(submissionId) || recorded.has(key)) return NextResponse.json({ ok: true, id: submissionId })

  let reply: unknown
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        secret,
        submissionId,
        name,
        email,
        phone: phone || '',
        businessName,
        businessCategory,
        service,
        message,
        ...attribution,
        consent: `Yes — ${CONSENT_VERSION}`,
        leadStatus: 'New',
        source: 'websellpro-agency-contact',
        submittedAt: new Date(now).toISOString(),
      }),
      // Apps Script answers a POST with a redirect to the response body.
      redirect: 'follow',
      cache: 'no-store',
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    })
    if (!res.ok) return failed(`http_${res.status}`, submissionId)
    try {
      reply = JSON.parse(await res.text())
    } catch {
      // HTML sign-in page, quota page, anything that is not the script's JSON.
      return failed('not_json', submissionId)
    }
  } catch (err) {
    return failed(err instanceof Error && err.name === 'TimeoutError' ? 'timeout' : 'network', submissionId)
  }

  const r = reply as { ok?: unknown; row?: unknown; error?: unknown } | null
  if (r?.ok !== true || typeof r.row !== 'number' || !Number.isInteger(r.row) || r.row < 2) {
    // The script's own error codes are a short fixed vocabulary; anything else is not echoed.
    const code = typeof r?.error === 'string' && /^[a-z_]{1,24}$/.test(r.error) ? r.error : 'unrecognised'
    return failed(`rejected_${code}`, submissionId)
  }

  recorded.set(submissionId, now)
  recorded.set(key, now)
  return NextResponse.json({ ok: true, id: submissionId })
}
