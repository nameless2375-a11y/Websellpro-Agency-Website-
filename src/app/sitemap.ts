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
  '/privacy-policy',
  '/terms',
  '/data-deletion',
  '/guides',
  '/guides/website-development-cost-in-india',
] as const

/** Significant content modification dates.
 *  Pages modified by the 2026-11-16 SEO change set use the release date.
 *  2026-12-20: /privacy renamed to /privacy-policy (old path is a 301) and all
 *  three legal pages updated for the Meta app submission — WhatsApp coverage,
 *  Google processor disclosure, security practices, deletion-request details.
 */
const lastModified: Record<string, string> = {
  '/': '2026-12-09',
  '/work': '2026-11-16',
  '/services': '2026-12-09',
  '/approach': '2026-11-16',
  '/pricing': '2026-12-09',
  '/contact': '2026-12-09',
  '/whatsapp': '2026-12-09',
  '/privacy-policy': '2026-12-20',
  '/terms': '2026-12-20',
  '/data-deletion': '2026-12-20',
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
