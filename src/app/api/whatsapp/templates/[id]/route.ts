import { NextResponse } from 'next/server'
import { authorizeRead } from '@/lib/meta/outbound-auth'
import { getWhatsAppTemplate } from '@/lib/whatsapp-templates'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function plain(body: string, status: number) {
  return new NextResponse(body, {
    status,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  })
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = authorizeRead(request)
  if (!auth.ok) return plain(auth.message, auth.status)

  const { id } = await params
  if (!/^\d{1,32}$/.test(id)) return plain('Bad Request: invalid template id', 400)

  const accessToken = process.env.META_WHATSAPP_ACCESS_TOKEN
  if (!accessToken) return plain('Service Unavailable: templates not configured', 503)

  try {
    const template = await getWhatsAppTemplate(id, accessToken)
    return NextResponse.json(template)
  } catch (error) {
    if (error instanceof Error && 'status' in error && (error.status === 502 || error.status === 503)) {
      return plain(error.status === 502 ? 'Bad Gateway: upstream failed' : 'Service Unavailable: upstream unreachable', error.status)
    }
    return plain('Service Unavailable: malformed upstream response', 503)
  }
}
