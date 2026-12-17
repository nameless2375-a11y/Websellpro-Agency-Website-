import type { MetadataRoute } from 'next'
import { siteConfig } from '@/lib/site'

/** Live routes only. Retired routes are 301s and must not appear here. */
const routes = [
  '/',
  '/work',
  '/services',
  '/approach',
  '/pricing',
  '/contact',
  '/whatsapp',
  '/privacy',
  '/terms',
  '/data-deletion',
  '/guides',
  '/guides/website-development-cost-in-india',
] as const

/** Significant content modification dates.
 *  Pages modified by the 2026-11-16 SEO change set use the release date.
 *  Privacy received new BreadcrumbList structured data, updated metadata, and
 *  substantive analytics/consent disclosures on 2026-11-22.
 */
const lastModified: Record<string, string> = {
  '/': '2026-12-09',
  '/work': '2026-11-16',
  '/services': '2026-12-09',
  '/approach': '2026-11-16',
  '/pricing': '2026-12-09',
  '/contact': '2026-12-09',
  '/whatsapp': '2026-12-09',
  '/privacy': '2026-12-09',
  '/terms': '2026-11-16',
  '/data-deletion': '2026-12-17',
  '/guides': '2026-12-09',
  '/guides/website-development-cost-in-india': '2026-12-08',
  // /pricing and /contact unchanged — no lastmod
}

export default function sitemap(): MetadataRoute.Sitemap {
  return routes.map((route) => {
    const entry: MetadataRoute.Sitemap[0] = {
      url: `${siteConfig.url}${route}`,
    }
    if (route in lastModified) {
      entry.lastModified = new Date(lastModified[route])
    }
    return entry
  })
}
