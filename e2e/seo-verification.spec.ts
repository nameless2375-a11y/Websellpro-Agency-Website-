import { test, expect } from '@playwright/test'

const PREVIEW_URL = process.env.E2E_BASE_URL || 'http://localhost:3210'

test.describe('SEO and Structured Data Verification', () => {
  test('Homepage - canonical, sitemap, robots', async ({ page }) => {
    await page.goto(`${PREVIEW_URL}/`, { waitUntil: 'domcontentloaded' })
    await page.waitForLoadState('networkidle')
    
    // Check canonical (without trailing slash is correct)
    const canonical = page.locator('link[rel="canonical"]')
    await expect(canonical).toHaveAttribute('href', 'https://www.websellpro.si')
    
    // Check meta robots
    const robotsMeta = page.locator('meta[name="robots"]')
    await expect(robotsMeta).toHaveAttribute('content', 'index, follow')
    
    // Check Open Graph (og:url also without trailing slash)
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      'content',
      'Website Design in Gujarat, India — WebSellPro',
    )
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', 'website')
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', 'https://www.websellpro.si')
  })

  test('Privacy page - meta description length <= 160', async ({ page }) => {
    await page.goto(`${PREVIEW_URL}/privacy-policy`, { waitUntil: 'domcontentloaded', timeout: 90000 })
    // Use load instead of networkidle to avoid timeout on slow network
    await page.waitForLoadState('load', { timeout: 90000 })
    
    const metaDescription = page.locator('meta[name="description"]')
    const content = await metaDescription.getAttribute('content')
    expect(content).toBeTruthy()
    expect(content!.length).toBeLessThanOrEqual(160)
    console.log(`Privacy meta description: ${content!.length} chars`)
  })

  test('Sitemap.xml - valid and accessible', async ({ page }) => {
    await page.goto(`${PREVIEW_URL}/sitemap.xml`, { waitUntil: 'domcontentloaded' })
    
    const bodyText = await page.locator('body').textContent()
    expect(bodyText).toContain('https://www.websellpro.si/')
    expect(bodyText).toContain('/services')
    expect(bodyText).toContain('/work')
    expect(bodyText).toContain('/approach')
    expect(bodyText).toContain('/pricing')
    expect(bodyText).toContain('/contact')
    expect(bodyText).toContain('/whatsapp')
    expect(bodyText).toContain('/privacy-policy')
    expect(bodyText).toContain('/terms')
    expect(bodyText).toContain('/data-deletion')
    expect(bodyText).toContain('/guides')
    expect(bodyText).toContain('/guides/website-development-cost-in-india')
    expect(bodyText).not.toContain('https://www.websellpro.si/api/')
    expect(bodyText).not.toContain('https://www.websellpro.si/thank-you')
    expect(bodyText).not.toContain('https://www.websellpro.si/privacy</loc>')
  })

  test('Robots.txt - valid and references sitemap', async ({ page }) => {
    await page.goto(`${PREVIEW_URL}/robots.txt`, { waitUntil: 'domcontentloaded' })
    
    const bodyText = await page.locator('body').textContent()
    // Case-insensitive check for User-agent
    expect(bodyText?.toLowerCase()).toContain('user-agent: *')
    expect(bodyText).toContain('Allow: /')
    expect(bodyText).toContain('Disallow: /api/')
    expect(bodyText).toContain('Disallow: /thank-you')
    expect(bodyText).toContain('Sitemap: https://www.websellpro.si/sitemap.xml')
  })

  test('Services page - LocalBusiness schema with areaServed', async ({ page }) => {
    await page.goto(`${PREVIEW_URL}/services`, { waitUntil: 'domcontentloaded' })
    await page.waitForLoadState('networkidle')
    
    // Check for LocalBusiness structured data
    const schemaScripts = page.locator('script[type="application/ld+json"]')
    const count = await schemaScripts.count()
    
    let foundLocalBusiness = false
    let foundAreaServed = false
    let foundPriceRange = false
    
    for (let i = 0; i < count; i++) {
      const content = await schemaScripts.nth(i).textContent()
      if (content && content.includes('LocalBusiness')) {
        foundLocalBusiness = true
        if (content.includes('areaServed')) foundAreaServed = true
        if (content.includes('priceRange')) foundPriceRange = true
      }
    }
    
    expect(foundLocalBusiness).toBe(true)
    expect(foundAreaServed).toBe(true)
    expect(foundPriceRange).toBe(true)
  })

  test('Services page - FAQPage schema present', async ({ page }) => {
    await page.goto(`${PREVIEW_URL}/services`, { waitUntil: 'domcontentloaded' })
    await page.waitForLoadState('networkidle')
    
    const schemaScripts = page.locator('script[type="application/ld+json"]')
    const count = await schemaScripts.count()
    
    let foundFAQPage = false
    
    for (let i = 0; i < count; i++) {
      const content = await schemaScripts.nth(i).textContent()
      if (content && content.includes('FAQPage')) {
        foundFAQPage = true
        break
      }
    }
    
    expect(foundFAQPage).toBe(true)
  })

  test('Pricing page - FAQPage schema present', async ({ page }) => {
    await page.goto(`${PREVIEW_URL}/pricing`, { waitUntil: 'domcontentloaded' })
    await page.waitForLoadState('networkidle')
    
    const schemaScripts = page.locator('script[type="application/ld+json"]')
    const count = await schemaScripts.count()
    
    let foundFAQPage = false
    
    for (let i = 0; i < count; i++) {
      const content = await schemaScripts.nth(i).textContent()
      if (content && content.includes('FAQPage')) {
        foundFAQPage = true
        break
      }
    }
    
    expect(foundFAQPage).toBe(true)
  })

  test('All pages - unique titles and descriptions', async ({ page }) => {
    const routes = [
      {
        path: '/',
        title: 'Website Design in Gujarat, India',
        shareTitle: 'Website Design in Gujarat, India — WebSellPro',
        description:
          'WebSellPro designs and builds production websites for small businesses in Gujarat, India. Three packages start at ₹9,999 — we build the working site and show it to you before any invoice.',
      },
      {
        path: '/services',
        title: 'Website Design & Development Services in India — WebSellPro',
        description:
          'Website design and build, rebuilds and rescues, and three clear packages from ₹9,999. Production Next.js sites you own — repository and deployment handed to you at launch.',
      },
      {
        path: '/approach',
        title: 'About WebSellPro — WebSellPro',
        description:
          'A small web studio based in Gujarat, India. We build your site first and show it to you before any invoice — you own the repository and every credential at handover.',
      },
      {
        path: '/pricing',
        title: 'Pricing — WebSellPro',
        description:
          'Three packages: Local Launch at ₹9,999, Business Growth at ₹19,999, and Custom Studio from ₹34,999. You see the finished site before you are invoiced.',
      },
      {
        path: '/work',
        title: 'Work — WebSellPro',
        description:
          'Ten live demo websites for local businesses, from cafés to dentists to yoga studios. Studio demonstrations for fictional businesses, honestly labelled.',
      },
      {
        path: '/contact',
        title: 'Contact WebSellPro — WebSellPro',
        description:
          'Tell us what your website needs to do. Three clear packages start at ₹9,999. A few sentences is enough to begin; no call required.',
      },
      {
        path: '/whatsapp',
        title: 'WhatsApp — WebSellPro',
        description:
          'Tell us what the site has to do with our four-step guided WhatsApp message. No call required to get a quote.',
      },
      {
        path: '/privacy-policy',
        title: 'Privacy Policy — WebSellPro',
        description:
          'What personal data we collect through our contact form, Instagram and WhatsApp, why, cookies and analytics, retention, and your rights to access or delete it.',
      },
      {
        path: '/terms',
        title: 'Terms of Service — WebSellPro',
        description:
          'Engagement terms: build-before-you-buy, payment on approval, timelines, ownership of code and repository, portfolio permission, integration use, and liability limits.',
      },
      {
        path: '/data-deletion',
        title: 'Data Deletion Instructions — WebSellPro',
        description:
          'How to disconnect Instagram, delete the personal data we hold — including WhatsApp message records — and what happens after you ask. Send requests to hello@websellpro.si.',
      },
      {
        path: '/guides',
        title: 'Guides & Insights — WebSellPro',
        description:
          'Practical guides on website cost, scope and decisions for small businesses in India — written from what we can actually verify.',
      },
      {
        path: '/guides/website-development-cost-in-india',
        title: 'Website Development Cost in India — WebSellPro',
        description:
          'What drives website cost in India for a small business: pages, design, content, forms, integrations, domain, hosting and upkeep. A practical budget guide.',
      },
    ]

    const titles = new Set<string>()
    const descriptions = new Set<string>()

    for (const route of routes) {
      const response = await page.goto(`${PREVIEW_URL}${route.path}`, { waitUntil: 'domcontentloaded' })
      expect(response?.ok(), `Expected 200 for ${route.path}`).toBe(true)
      await expect(page).toHaveTitle(route.title)
      await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', route.description)

      const canonical =
        route.path === '/' ? 'https://www.websellpro.si' : `https://www.websellpro.si${route.path}`
      const shareTitle = 'shareTitle' in route ? route.shareTitle : route.title
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', canonical)
      await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', shareTitle)
      await expect(page.locator('meta[name="twitter:title"]')).toHaveAttribute('content', shareTitle)

      expect(titles.has(route.title), `Duplicate title: ${route.title}`).toBe(false)
      expect(descriptions.has(route.description), `Duplicate description for ${route.path}`).toBe(false)
      titles.add(route.title)
      descriptions.add(route.description)
    }
  })

  test('Work page - image-led cards link to live demo sites', async ({ page }) => {
    await page.goto(`${PREVIEW_URL}/work`, { waitUntil: 'domcontentloaded' })

    const cards = page.locator('.range-card')
    await expect(cards).toHaveCount(10)
    await expect(cards.first().locator('.media-frame img')).toBeVisible()
    await expect(page.locator('a[href^="https://"]').filter({ hasText: 'Open the live site' }).first()).toBeVisible()
    await expect(page.locator('a[href*="contact?category="]')).toHaveCount(0)
    await expect(page.locator('a[href*="contact?package="]')).toHaveCount(0)
  })

  test('Pricing page - package CTAs use package prefill', async ({ page }) => {
    await page.goto(`${PREVIEW_URL}/pricing`, { waitUntil: 'domcontentloaded' })

    for (const packageId of ['local-launch', 'business-growth', 'custom-studio']) {
      await expect(page.locator(`a[href="/contact?package=${packageId}"]`)).toBeVisible()
    }
    await expect(page.locator('a[href*="contact?category="]')).toHaveCount(0)
  })

  test('Contact page links to the separate WhatsApp route', async ({ page }) => {
    await page.goto(`${PREVIEW_URL}/contact`, { waitUntil: 'domcontentloaded', timeout: 90000 })
    await page.waitForLoadState('load', { timeout: 90000 })

    await expect(page.locator('main a[href^="https://wa.me/"]')).toHaveCount(0)
    await expect(page.locator('footer a[href="/whatsapp"]')).toBeVisible()

    await page.goto(`${PREVIEW_URL}/whatsapp`, { waitUntil: 'domcontentloaded', timeout: 90000 })
    await expect(page.locator('[data-enquiry]')).toBeVisible()
  })

  test('Contact page - package prefill shows selected package', async ({ page }) => {
    await page.goto(`${PREVIEW_URL}/contact?package=local-launch`, { waitUntil: 'domcontentloaded', timeout: 90000 })

    await expect(page.locator('h1')).toContainText('Tell us what your website needs to do')
    await expect(page.locator('form')).toContainText('You are enquiring about Local Launch — ₹9,999.')
  })
})
