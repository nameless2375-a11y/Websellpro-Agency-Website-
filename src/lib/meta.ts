import type { Metadata } from 'next'
import { siteConfig } from '@/lib/site'

/**
 * Per-page metadata. Next.js does not carry a page's title/description into the
 * layout's openGraph/twitter objects, so without this every shared link previews
 * as the homepage. The share image still comes from app/opengraph-image.tsx.
 */
export function pageMeta(title: string, description: string, path: string): Metadata {
  const full = `${title} — ${siteConfig.name}`
  return {
    title,
    description,
    openGraph: {
      title: full,
      description,
      url: path,
      siteName: siteConfig.name,
      locale: 'en_IN',
      type: 'website',
    },
    twitter: { card: 'summary_large_image', title: full, description },
  }
}
