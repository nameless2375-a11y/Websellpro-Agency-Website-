import type { MetadataRoute } from 'next'
import { siteConfig } from '@/lib/site'

/**
 * Public pages are open to every crawler. /api/ is not content (it also covers
 * the Meta webhooks, OAuth callbacks, founder admin API and contact intake) and
 * /thank-you is the post-submission page (also noindex in its own metadata).
 * /instagram is the founder-only dashboard: it is behind Basic auth, sends
 * noindex metadata and is absent from the sitemap, and is disallowed too so
 * crawlers do not probe a protected surface.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/api/', '/thank-you', '/instagram'],
    },
    sitemap: `${siteConfig.url}/sitemap.xml`,
  }
}
