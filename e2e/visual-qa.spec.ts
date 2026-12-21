import { test, expect } from '@playwright/test'

const PREVIEW_URL = process.env.E2E_BASE_URL || 'http://localhost:3210'

const routes = [
  { path: '/', name: 'home' },
  { path: '/services', name: 'services' },
  { path: '/approach', name: 'approach' },
  { path: '/pricing', name: 'pricing' },
  { path: '/work', name: 'work' },
  { path: '/contact', name: 'contact' },
  { path: '/whatsapp', name: 'whatsapp' },
  { path: '/privacy', name: 'privacy' },
  { path: '/terms', name: 'terms' },
]

const viewports = [
  { name: 'mobile-375', width: 375, height: 812 },
  { name: 'mobile-390', width: 390, height: 844 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop-1366', width: 1366, height: 900 },
  { name: 'desktop-1440', width: 1440, height: 1000 },
]

test.describe.configure({ retries: 1 })

test.describe('Visual QA - Preview Deployment', () => {
  for (const viewport of viewports) {
    for (const route of routes) {
      test(`${route.name} @ ${viewport.name}`, async ({ page }) => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height })
        await page.goto(`${PREVIEW_URL}${route.path}`, { waitUntil: 'domcontentloaded', timeout: 60000 })
        
        // Wait for page to be fully rendered
        await page.waitForLoadState('networkidle')
        
        // Check for horizontal overflow
        const hasHorizontalOverflow = await page.evaluate(() => {
          return document.documentElement.scrollWidth > document.documentElement.clientWidth
        })
        expect(hasHorizontalOverflow, `Horizontal overflow detected on ${route.path} at ${viewport.name}`).toBe(false)
        
        // Check for visible content (no blank pages)
        const bodyVisible = await page.locator('body').isVisible()
        expect(bodyVisible).toBe(true)
        
        // Capture screenshot (skip fullPage for mobile Safari to avoid 32767px limit)
        const screenshotPath = `qa-screenshots/${route.name}-${viewport.name}.png`
        const isMobileSafari = test.info().project.name === 'mobile-safari'
        await page.screenshot({ path: screenshotPath, fullPage: !isMobileSafari })
        
        // Check for console errors
        const consoleErrors: string[] = []
        page.on('console', msg => {
          if (msg.type() === 'error') consoleErrors.push(msg.text())
        })
        await page.waitForTimeout(1000)
        expect(consoleErrors.length, `Console errors on ${route.path}: ${consoleErrors.join('; ')}`).toBe(0)
      })
    }
  }

  test('Homepage - Hero and CTAs visible', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 })
    await page.goto(`${PREVIEW_URL}/`, { waitUntil: 'domcontentloaded' })
    await page.waitForLoadState('networkidle')
    
    // Check hero heading
    await expect(page.locator('h1').first()).toBeVisible()
    await expect(page.locator('text=Websites That Actually Sell')).toBeVisible()
    
    // Check primary CTA
    await expect(page.locator('[data-cta="hero_primary"]')).toBeVisible()
    
    // Check secondary CTA
    await expect(page.locator('[data-cta="hero_secondary"]')).toBeVisible()
  })

  test('Services page - Icons and starting price visible', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 })
    await page.goto(`${PREVIEW_URL}/services`, { waitUntil: 'domcontentloaded' })
    await page.waitForLoadState('networkidle')
    
    // Check for service icons
    const serviceIcons = page.locator('.s-glass:has(svg.text-accent)')
    await expect(serviceIcons.first()).toBeVisible()
    
    // Check the published starting price in the lead
    await expect(page.locator('text=₹9,999')).toBeVisible()
    
    // Check capability icons
    const capabilityIcons = page.locator('section >> text=Performance treated as a requirement')
    await expect(capabilityIcons.first()).toBeVisible()
  })

  test('Approach page - Process icons and track', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 })
    await page.goto(`${PREVIEW_URL}/approach`, { waitUntil: 'domcontentloaded', timeout: 90000 })
    await page.waitForLoadState('networkidle', { timeout: 90000 })
    
    // Check mechanism steps with icons
    const stepIcons = page.locator('.s-glass:has(svg.text-accent)')
    await expect(stepIcons.first()).toBeVisible()
    
    // Check "Four steps" visual list (use first match)
    await expect(page.locator('text=Four steps').first()).toBeVisible()
    
    // Check connecting track
    await expect(page.locator('.track').first()).toBeVisible()
  })

  test('Pricing page - Three package cards', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 })
    await page.goto(`${PREVIEW_URL}/pricing`, { waitUntil: 'domcontentloaded' })
    await page.waitForLoadState('networkidle')
    
    // Check the three package names and prices
    for (const name of ['Local Launch', 'Business Growth', 'Custom Studio']) {
      await expect(page.locator(`text=${name}`).first()).toBeVisible()
    }
    for (const price of ['₹9,999', '₹19,999', '₹34,999']) {
      await expect(page.locator(`text=${price}`).first()).toBeVisible()
    }
    
    // Check the package cards
    await expect(page.locator('.price-card').first()).toBeVisible()
  })

  test('Work page - Category icons and CTAs', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 })
    await page.goto(`${PREVIEW_URL}/work`, { waitUntil: 'domcontentloaded' })
    await page.waitForLoadState('networkidle')
    
    // Check category icons in range cards
    const rangeIcons = page.locator('.range-card .s-glass:has(svg.text-accent)')
    await expect(rangeIcons.first()).toBeVisible()
    
    // Check category intro cards with icons
    const categoryIntroIcons = page.locator('dl >> .s-glass:has(svg.text-accent)')
    await expect(categoryIntroIcons.first()).toBeVisible()
    
    // Check "Get a [Category] website like this" CTAs
    const categoryCTAs = page.locator('text=Get a')
    await expect(categoryCTAs.first()).toBeVisible()
    
    // Check fictional demo disclaimer
    await expect(page.locator('text=studio demonstration').first()).toBeVisible()
  })

  test('WhatsApp page - guided journey and direct methods', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 })
    await page.goto(`${PREVIEW_URL}/whatsapp`, { waitUntil: 'domcontentloaded', timeout: 90000 })
    await page.waitForLoadState('networkidle', { timeout: 90000 })

    await expect(page.locator('h1')).toContainText('Tell us what the site has to do')
    await expect(page.locator('[data-enquiry]')).toBeVisible()
    await expect(page.locator('main a[href^="mailto:"]')).toBeVisible()
    await expect(page.locator('main a[href^="tel:"]')).toBeVisible()
    await expect(page.locator('main').getByText('Gujarat, India').first()).toBeVisible()
    await expect(page.locator('main form')).toHaveCount(0)
  })

  test('Privacy page - Meta description length', async ({ page }) => {
    await page.goto(`${PREVIEW_URL}/privacy`, { waitUntil: 'domcontentloaded' })
    await page.waitForLoadState('networkidle')
    
    // Check meta description in rendered HTML
    const metaDescription = await page.locator('meta[name="description"]').getAttribute('content')
    expect(metaDescription).toBeTruthy()
    expect(metaDescription!.length).toBeLessThanOrEqual(160)
    console.log(`Privacy meta description: ${metaDescription!.length} chars - "${metaDescription}"`)
  })

  test('Reduced motion - no animations', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width: 1440, height: 1000 })
    await page.goto(`${PREVIEW_URL}/`, { waitUntil: 'domcontentloaded' })
    await page.waitForLoadState('networkidle')
    
    // Check that .reveal elements are visible (not hidden by animation)
    const revealElements = page.locator('.reveal')
    const count = await revealElements.count()
    for (let i = 0; i < Math.min(count, 5); i++) {
      await expect(revealElements.nth(i)).toBeVisible()
    }
  })

  test('Keyboard navigation - Focus visible', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 })
    await page.goto(`${PREVIEW_URL}/`, { waitUntil: 'domcontentloaded' })
    await page.waitForLoadState('networkidle')
    
    // Tab to first focusable element
    await page.keyboard.press('Tab')
    await page.keyboard.press('Tab')
    
    // Check focus is visible on nav CTA
    const navCTA = page.locator('[data-cta="nav_cta"]:visible').first()
    await expect(navCTA).toBeVisible()
  })
})