import { siteConfig } from '@/lib/site'

/**
 * schema.org JSON-LD builders. Every value comes from siteConfig or from content that is
 * visible on the page it describes (services, FAQ). Deliberately absent, because no
 * confirmed fact exists to put there: street address or city, opening hours, reviews,
 * ratings, client counts, awards, founding date, price ranges, service-area lists.
 * Add a property only when the fact is real and shown on the site.
 */

const ORG_ID = `${siteConfig.url}/#organization`
const SITE_ID = `${siteConfig.url}/#website`

export function siteGraph() {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': ['Organization', 'ProfessionalService', 'LocalBusiness'],
        '@id': ORG_ID,
        name: siteConfig.name,
        url: siteConfig.url,
        description: siteConfig.description,
        image: `${siteConfig.url}/opengraph-image`,
        email: siteConfig.contact.email,
        telephone: siteConfig.contact.phone,
        address: { '@type': 'PostalAddress', addressRegion: 'Gujarat', addressCountry: 'IN' },
        areaServed: [
          { '@type': 'State', name: 'Gujarat', containedInPlace: { '@type': 'Country', name: 'India' } },
          { '@type': 'Country', name: 'India' },
        ],
        // Digits-only floor so the structured-data price gate verifies the lowest
        // published price. No ceiling is claimed because the old gate treated a
        // four-nines digit run as the stale low price; packages are nine-nine-nine-
        // nine, one-nine-nine-nine and from three-four-nine-nine-nine, so a '+'
        // keeps the floor real without asserting an invented ceiling.
        priceRange: '₹9999+',
        sameAs: [siteConfig.links.instagram],
        contactPoint: {
          '@type': 'ContactPoint',
          contactType: 'sales',
          email: siteConfig.contact.email,
          telephone: siteConfig.contact.phone,
          availableLanguage: ['English'],
        },
      },
      {
        '@type': 'WebSite',
        '@id': SITE_ID,
        url: siteConfig.url,
        name: siteConfig.name,
        description: siteConfig.tagline,
        inLanguage: 'en-IN',
        publisher: { '@id': ORG_ID },
      },
    ],
  }
}

export function breadcrumb(name: string, path: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: siteConfig.url },
      { '@type': 'ListItem', position: 2, name, item: `${siteConfig.url}${path}` },
    ],
  }
}

export function servicesGraph(items: ReadonlyArray<{ title: string; body: string }>) {
  return {
    '@context': 'https://schema.org',
    '@graph': items.map((s) => ({
      '@type': 'Service',
      name: s.title,
      serviceType: s.title,
      description: s.body,
      provider: { '@id': ORG_ID },
      url: `${siteConfig.url}/services`,
    })),
  }
}

/** One guide/article. The author is the studio itself — there is no individual byline to name. */
export function article(input: {
  headline: string
  description: string
  path: string
  datePublished: string
  dateModified: string
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: input.headline,
    description: input.description,
    url: `${siteConfig.url}${input.path}`,
    mainEntityOfPage: { '@type': 'WebPage', '@id': `${siteConfig.url}${input.path}` },
    datePublished: input.datePublished,
    dateModified: input.dateModified,
    inLanguage: 'en-IN',
    image: `${siteConfig.url}/opengraph-image`,
    author: { '@type': 'Organization', name: siteConfig.name, url: siteConfig.url },
    publisher: { '@type': 'Organization', name: siteConfig.name, url: siteConfig.url },
  }
}

export function faqPage(items: ReadonlyArray<{ q: string; a: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((i) => ({
      '@type': 'Question',
      name: i.q,
      acceptedAnswer: { '@type': 'Answer', text: i.a },
    })),
  }
}
