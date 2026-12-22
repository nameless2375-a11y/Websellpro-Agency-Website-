import type { MetadataRoute } from 'next'
import { siteConfig } from '@/lib/site'

/**
 * Public pages are open to every crawler. /api/ is a form endpoint, not content, and
 * /thank-you is the post-submission page (also noindex in its own metadata). The
 * founder-only /instagram dashboard (present on the Meta integration branch) carries
 * its own noindex metadata and is excluded from the sitemap, so it is not listed here.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/api/', '/thank-you'],
    },
    sitemap: `${siteConfig.url}/sitemap.xml`,
  }
}
