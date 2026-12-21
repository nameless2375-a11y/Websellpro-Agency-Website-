import { describe, expect, it } from 'vitest'
import sitemap from './sitemap'

describe('sitemap', () => {
  it('dates the privacy notice by its latest substantive change', () => {
    const privacy = sitemap().find((entry) => entry.url.endsWith('/privacy-policy'))

    expect(privacy?.lastModified).toEqual(new Date('2026-12-20'))
  })

  it('does not list the retired /privacy route', () => {
    const urls = sitemap().map((entry) => entry.url)

    // /privacy is a 301 to /privacy-policy (next.config.ts); retired routes stay out.
    expect(urls.some((url) => url.endsWith('/privacy'))).toBe(false)
  })

  it('lists the guides index and the published guide', () => {
    const urls = sitemap().map((entry) => entry.url)

    expect(urls.some((url) => url.endsWith('/guides'))).toBe(true)
    expect(urls.some((url) => url.endsWith('/guides/website-development-cost-in-india'))).toBe(true)
  })

  it('dates the guides index by its release', () => {
    const guides = sitemap().find((entry) => entry.url.endsWith('/guides'))

    expect(guides?.lastModified).toEqual(new Date('2026-12-09'))
  })

  it('lists the independent WhatsApp route', () => {
    const urls = sitemap().map((entry) => entry.url)

    expect(urls.some((url) => url.endsWith('/whatsapp'))).toBe(true)
  })
})
