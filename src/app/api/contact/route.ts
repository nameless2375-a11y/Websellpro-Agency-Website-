import { NextResponse } from 'next/server'

/**
 * Contact form endpoint. Validates on the server, drops honeypot submissions,
 * rate-limits per IP, then forwards the payload to CONTACT_WEBHOOK_URL (server-only
 * env — the destination is never exposed to the browser).
 *
 * Payload keys are a contract shared with the receiving n8n workflow
 * (VdGAh9M9Ge8Ku95Y). Do not rename them without updating it.
 */

const WINDOW_MS = 10 * 60 * 1000
const MAX_PER_WINDOW = 5
// ponytail: per-instance memory, so the limit resets on cold start and is not shared
// across regions. Enough to blunt a single noisy bot; move to a KV store if spam persists.
const hits = new Map<string, number[]>()

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

function limited(ip: string) {
  const now = Date.now()
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS)
  recent.push(now)
  hits.set(ip, recent)
  return recent.length > MAX_PER_WINDOW
}

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

export async function POST(req: Request) {
  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'invalid' }, { status: 400 })
  }

  // Honeypot: real people never see this field. Pretend success so bots learn nothing.
  if (str(body.website, 200)) return NextResponse.json({ ok: true })

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  if (limited(ip)) return NextResponse.json({ error: 'rate_limited' }, { status: 429 })

  const name = str(body.name, 120)
  const email = str(body.email, 200)
  const businessName = str(body.company, 160)
  const message = str(body.message, 5000)
  if (!name || !EMAIL.test(email) || message.length < 2) {
    return NextResponse.json({ error: 'invalid' }, { status: 400 })
  }

  const webhook = process.env.CONTACT_WEBHOOK_URL
  if (!webhook) return NextResponse.json({ error: 'unconfigured' }, { status: 503 })

  try {
    const res = await fetch(webhook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        email,
        businessName,
        message,
        source: 'websellpro-agency-contact',
        submittedAt: new Date().toISOString(),
      }),
    })
    if (!res.ok) throw new Error(String(res.status))
  } catch {
    return NextResponse.json({ error: 'delivery_failed' }, { status: 502 })
  }

  return NextResponse.json({ ok: true })
}
