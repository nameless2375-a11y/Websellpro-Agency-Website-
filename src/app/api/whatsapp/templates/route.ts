import { NextResponse } from 'next/server'
import { authorizeRead } from '@/lib/meta/outbound-auth'
import { listWhatsAppTemplates } from '@/lib/whatsapp-templates'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function plain(body: string, status: number) {
  return new NextResponse(body, {
    status,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  })
}

export async function GET(request: Request) {
  const auth = authorizeRead(request)
  if (!auth.ok) return plain(auth.message, auth.status)

  const accessToken = process.env.META_WHATSAPP_ACCESS_TOKEN
  const wabaId = process.env.META_WHATSAPP_BUSINESS_ACCOUNT_ID
  if (!accessToken || !wabaId) return plain('Service Unavailable: templates not configured', 503)

  const url = new URL(request.url)
  const limit = Number(url.searchParams.get('limit') ?? '25')
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) return plain('Bad Request: invalid limit', 400)
  const after = url.searchParams.get('after') ?? undefined
  if (after && after.length > 512) return plain('Bad Request: invalid cursor', 400)

  try {
    const result = await listWhatsAppTemplates({ wabaId, accessToken, limit, after })
    return NextResponse.json(result)
  } catch (error) {
    if (error instanceof Error && 'status' in error && (error.status === 502 || error.status === 503)) {
      return plain(error.status === 502 ? 'Bad Gateway: upstream failed' : 'Service Unavailable: upstream unreachable', error.status)
    }
    return plain('Service Unavailable: malformed upstream response', 503)
  }
}
