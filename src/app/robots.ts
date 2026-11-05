import type { MetadataRoute } from 'next'
import { siteConfig } from '@/lib/site'

/**
 * Public pages are open to every crawler. /api/ is a form endpoint, not content, and
 * /thank-you is the post-submission page (also noindex in its own metadata). Nothing
 * else is private: there are no admin, dashboard or customer routes on this site.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/api/', '/thank-you'],
    },
    sitemap: `${siteConfig.url}/sitemap.xml`,
    host: siteConfig.url,
  }
}
