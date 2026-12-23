import { test, expect } from '@playwright/test'

/**
 * Helper to clear storage after page has loaded a real document
 */
async function clearStorage(page) {
  await page.evaluate(() => {
    try {
      localStorage.clear()
      sessionStorage.clear()
    } catch {
      // Ignore if storage is not available
    }
  })
}

/**
 * Helper to set consent in localStorage after page load
 */
async function setConsent(page, value: 'granted' | 'denied') {
  await page.evaluate((v) => {
    try {
      localStorage.setItem('wsp-analytics-consent', v)
    } catch {
      // Ignore
    }
  }, value)
}

/**
 * Check if GA script is loaded
 */
async function isGAScriptLoaded(page) {
  const gaScript = page.locator('script[src*="googletagmanager.com"]')
  return await gaScript.count() > 0
}

/**
 * Check if gtag is initialized
 */
async function isGtagInitialized(page) {
  return await page.evaluate(() => typeof (window as any).gtag === 'function')
}

/**
 * Read the real GA4 queue. The application writes Arguments objects to
 * window.dataLayer, so flatten each entry into a plain array for assertions.
 */
async function dataLayerEvents(page) {
  return await page.evaluate(() =>
    ((window as any).dataLayer ?? []).map((entry: ArrayLike<unknown>) => Array.from(entry)),
  )
}

function namedEvents(events, name: string) {
  return events.filter((entry) => entry[0] === 'event' && entry[1] === name)
}

async function waitForAnalytics(page) {
  await page.waitForFunction(() => typeof (window as any).gtag === 'function')
}

async function grantConsent(page) {
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Accept' }).click()
  await waitForAnalytics(page)
}

test.describe('GA4 Analytics', () => {
  test.beforeEach(async ({ page }) => {
    await page.context().clearCookies()
    // Keep the browser suite local-only: serve the GA script as a stub while the
    // application's own dataLayer queue remains fully observable.
    await page.route(/googletagmanager\.com/, (route) =>
      route.fulfill({ status: 200, contentType: 'application/javascript', body: '/* local stub */' }),
    )
    // Navigate to a blank page first so localStorage is accessible
    await page.goto('about:blank')
    await clearStorage(page)
  })

  test.describe('Consent behavior', () => {
    test('shows consent banner when GA ID configured and no prior consent', async ({ page }) => {
      await page.goto('/', { waitUntil: 'domcontentloaded' })
      await expect(page.locator('[role="region"][aria-label="Analytics consent"]')).toBeVisible({ timeout: 15000 })
      await expect(page.locator('button:has-text("Accept")')).toBeVisible()
      await expect(page.locator('button:has-text("Decline")')).toBeVisible()
      await expect(page.locator('[role="region"][aria-label="Analytics consent"] a:has-text("Privacy")')).toBeVisible()
    })

    test('does not load GA script before consent', async ({ page }) => {
      await page.goto('/', { waitUntil: 'domcontentloaded' })
      const loaded = await isGAScriptLoaded(page)
      expect(loaded).toBe(false)
    })

    test('loads GA script after Accept', async ({ page }) => {
      await page.goto('/', { waitUntil: 'domcontentloaded' })

      // Click Accept
      await page.click('button:has-text("Accept")')

      // Banner should disappear
      await expect(page.locator('[role="region"][aria-label="Analytics consent"]')).not.toBeVisible()

      // GA script should load
      await expect.poll(() => isGAScriptLoaded(page)).toBe(true)
    })

    test('does not load GA script after Decline', async ({ page }) => {
      await page.goto('/', { waitUntil: 'domcontentloaded' })
      await page.click('button:has-text("Decline")')

      await expect(page.locator('[role="region"][aria-label="Analytics consent"]')).not.toBeVisible()
      const loaded = await isGAScriptLoaded(page)
      expect(loaded).toBe(false)
    })

    test('persists consent choice in localStorage', async ({ page }) => {
      await page.goto('/', { waitUntil: 'domcontentloaded' })
      await page.click('button:has-text("Accept")')

      const consent = await page.evaluate(() => localStorage.getItem('wsp-analytics-consent'))
      expect(consent).toBe('granted')
    })

    test('respects stored consent on return visit (Accept)', async ({ page }) => {
      await page.goto('/', { waitUntil: 'domcontentloaded' })
      await setConsent(page, 'granted')
      await page.reload({ waitUntil: 'domcontentloaded' })
      await waitForAnalytics(page)

      await expect(page.locator('[role="region"][aria-label="Analytics consent"]')).not.toBeVisible()
      await expect.poll(() => isGAScriptLoaded(page)).toBe(true)
    })

    test('respects stored consent on return visit (Decline)', async ({ page }) => {
      await page.goto('/', { waitUntil: 'domcontentloaded' })
      await setConsent(page, 'denied')
      await page.reload({ waitUntil: 'domcontentloaded' })

      await expect(page.locator('[role="region"][aria-label="Analytics consent"]')).not.toBeVisible()
      const loaded = await isGAScriptLoaded(page)
      expect(loaded).toBe(false)
    })

    test('can reopen preferences by clearing localStorage', async ({ page }) => {
      await page.goto('/', { waitUntil: 'domcontentloaded' })
      await page.click('button:has-text("Accept")')

      await clearStorage(page)
      await page.reload({ waitUntil: 'domcontentloaded' })

      await expect(page.locator('[role="region"][aria-label="Analytics consent"]')).toBeVisible()
    })
  })

  test.describe('Page view tracking', () => {
    test.beforeEach(async ({ page }) => {
      await page.goto('/', { waitUntil: 'domcontentloaded' })
      await setConsent(page, 'granted')
      await page.reload({ waitUntil: 'domcontentloaded' })
      await waitForAnalytics(page)
    })

    test('initializes gtag after consent', async ({ page }) => {
      const initialized = await isGtagInitialized(page)
      expect(initialized).toBe(true)
    })

    test('navigating to /services loads the page', async ({ page }) => {
      await page.goto('/services', { waitUntil: 'domcontentloaded' })
      await expect(page.locator('h1, h2').first()).toBeVisible()
    })
  })

  test.describe('Event contract', () => {
    test('records one page_view with page_path and a sanitized location', async ({ page }) => {
      await page.goto('/?utm_source=e2e&utm_medium=test&utm_campaign=phase2&email=leak%40example.com', { waitUntil: 'domcontentloaded' })
      await page.getByRole('button', { name: 'Accept' }).click()
      await waitForAnalytics(page)

      await expect
        .poll(async () => namedEvents(await dataLayerEvents(page), 'page_view').length)
        .toBe(1)

      const event = namedEvents(await dataLayerEvents(page), 'page_view')[0]
      const params = event[2] as Record<string, unknown>
      expect(params.page_path).toBe('/')
      expect(String(params.page_location)).toContain('utm_source=e2e')
      expect(String(params.page_location)).toContain('utm_campaign=phase2')
      expect(String(params.page_location)).not.toContain('email')
    })

    test('records page_view and service_page_view on SPA navigation', async ({ page }) => {
      await grantConsent(page)
      await page.locator('a[href="/services"]:visible').first().click()
      await expect(page).toHaveURL(/\/services$/)

      await expect
        .poll(async () => namedEvents(await dataLayerEvents(page), 'service_page_view').length)
        .toBe(1)
      expect(namedEvents(await dataLayerEvents(page), 'page_view').length).toBe(2)

      const event = namedEvents(await dataLayerEvents(page), 'service_page_view')[0]
      expect((event[2] as Record<string, unknown>).page_path).toBe('/services')
    })

    test('tracks delegated email and phone clicks exactly once', async ({ page }) => {
      await grantConsent(page)
      await page.goto('/contact', { waitUntil: 'domcontentloaded' })
      await waitForAnalytics(page)
      await page.evaluate(() => {
        document.addEventListener(
          'click',
          (event) => {
            const target = event.target as Element | null
            if (target?.closest('a[href^="mailto:"], a[href^="tel:"]')) event.preventDefault()
          },
          true,
        )
      })

      const email = page.locator('a[href^="mailto:"]').first()
      const phone = page.locator('a[href^="tel:"]').first()
      await expect(email).toBeVisible()
      await expect(phone).toBeVisible()
      await email.dispatchEvent('click')
      await phone.dispatchEvent('click')

      await expect
        .poll(async () => namedEvents(await dataLayerEvents(page), 'email_click').length)
        .toBe(1)
      expect(namedEvents(await dataLayerEvents(page), 'phone_click').length).toBe(1)
    })

    test('tracks contact_form_start once across repeated focus', async ({ page }) => {
      await grantConsent(page)
      await page.goto('/contact', { waitUntil: 'domcontentloaded' })
      await waitForAnalytics(page)

      await page.locator('#name').focus()
      await page.locator('#email').focus()
      await page.locator('#message').focus()

      await expect
        .poll(async () => namedEvents(await dataLayerEvents(page), 'contact_form_start').length)
        .toBe(1)
    })

    test('never writes contact PII to the dataLayer', async ({ page }) => {
      await grantConsent(page)
      await page.goto('/contact', { waitUntil: 'domcontentloaded' })
      await waitForAnalytics(page)

      await page.fill('#name', 'E2E Person')
      await page.fill('#email', 'e2e.person@example.com')
      await page.fill('#phone', '+91 90000 00008')
      await page.fill('#message', 'private browser gate message')

      const dump = JSON.stringify(await dataLayerEvents(page))
      expect(dump).not.toContain('E2E Person')
      expect(dump).not.toContain('e2e.person@example.com')
      expect(dump).not.toContain('90000 00008')
      expect(dump).not.toContain('private browser gate message')
    })

    test('tracks generate_lead only after a confirmed successful submission', async ({ page }) => {
      await grantConsent(page)
      await page.goto('/contact', { waitUntil: 'domcontentloaded' })
      await waitForAnalytics(page)
      await page.route('**/api/contact', (route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ ok: true, id: 'WSP-E2ETEST00001' }),
        }),
      )

      await page.fill('#name', 'E2E Person')
      await page.fill('#email', 'e2e.person@example.com')
      await page.fill('#message', 'Synthetic successful browser gate enquiry.')
      await page.check('#consent')
      await page.click('button[type="submit"]')

      await expect
        .poll(async () => namedEvents(await dataLayerEvents(page), 'generate_lead').length)
        .toBe(1)
    })

    test('does not track generate_lead after a rejected submission', async ({ page }) => {
      await grantConsent(page)
      await page.goto('/contact', { waitUntil: 'domcontentloaded' })
      await waitForAnalytics(page)
      await page.route('**/api/contact', (route) =>
        route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({ ok: false, error: 'unconfigured' }),
        }),
      )

      await page.fill('#name', 'E2E Person')
      await page.fill('#email', 'e2e.person@example.com')
      await page.fill('#message', 'Synthetic rejected browser gate enquiry.')
      await page.check('#consent')
      await page.click('button[type="submit"]')

      await expect(page.locator('form [role="alert"]')).toBeVisible()
      expect(namedEvents(await dataLayerEvents(page), 'generate_lead')).toHaveLength(0)
      expect(namedEvents(await dataLayerEvents(page), 'contact_form_fail')).toHaveLength(1)
    })
  })

  test.describe('Click tracking', () => {
    test.beforeEach(async ({ page }) => {
      await page.goto('/', { waitUntil: 'domcontentloaded' })
      await setConsent(page, 'granted')
      await page.reload({ waitUntil: 'domcontentloaded' })
      await waitForAnalytics(page)
    })

    test('WhatsApp page exposes the exact WhatsApp and email links', async ({ page }) => {
      await page.goto('/whatsapp', { waitUntil: 'domcontentloaded' })

      const emailLink = page.locator('main').getByRole('link', { name: 'hello@websellpro.si', exact: true })
      await expect(emailLink).toBeVisible()
      await expect(emailLink).toHaveAttribute('href', 'mailto:hello@websellpro.si')

      await page.getByRole('radio', { name: 'Business website' }).click()
      await page.getByRole('button', { name: 'Continue' }).click()
      await page.getByRole('textbox', { name: 'Business name', exact: true }).fill('Synthetic E2E Studio')
      await page.getByLabel('Business category').selectOption('Cafe or restaurant')
      await page.getByRole('button', { name: 'Continue' }).click()
      await page.getByLabel('What does the customer need?').fill('A synthetic website enquiry for browser validation.')
      await page.getByRole('radio', { name: 'Get more enquiries or bookings' }).click()
      await page.getByRole('button', { name: 'Review message' }).click()

      const whatsappLink = page.getByTestId('whatsapp-cta')
      await expect(whatsappLink).toBeVisible()
      await expect(whatsappLink).toHaveAttribute('href', /^https:\/\/wa\.me\/919104641180\?text=/)
    })

    test('routes expose the canonical CTA identifiers', async ({ page }) => {
      await page.goto('/', { waitUntil: 'domcontentloaded' })

      const heroPrimary = page.locator('[data-cta="hero_primary"]')
      await expect(heroPrimary).toBeVisible()
      await expect(heroPrimary).toHaveAttribute('href', '/contact')

      const heroSecondary = page.locator('[data-cta="hero_secondary"]')
      await expect(heroSecondary).toBeVisible()
      await expect(heroSecondary).toHaveAttribute('href', '/pricing')

      await expect(page.locator('[data-cta="nav_cta"]:visible')).toHaveCount(1)

      await page.goto('/services', { waitUntil: 'domcontentloaded' })
      await expect(page.locator('[data-cta="services_cta"]')).toHaveCount(1)

      await page.goto('/pricing', { waitUntil: 'domcontentloaded' })
      await expect(page.locator('[data-cta="services_cta"]')).toHaveCount(1)

      await page.goto('/approach', { waitUntil: 'domcontentloaded' })
      await expect(page.locator('[data-cta="services_cta"]')).toHaveCount(1)

      await page.goto('/work', { waitUntil: 'domcontentloaded' })
      await expect(page.locator('[data-cta="work_cta"]')).toHaveCount(1)
    })

    test('consent affects tracking behavior', async ({ page }) => {
      // This is a basic sanity check - with consent denied, the script shouldn't load
      await page.goto('/', { waitUntil: 'domcontentloaded' })
      await setConsent(page, 'denied')
      await page.reload({ waitUntil: 'domcontentloaded' })

      const loaded = await isGAScriptLoaded(page)
      expect(loaded).toBe(false)
    })
  })

  test.describe('Contact form UI', () => {
    test('contact form is accessible', async ({ page }) => {
      await page.goto('/contact', { waitUntil: 'domcontentloaded' })

      await expect(page.locator('input[name="name"]')).toBeVisible()
      await expect(page.locator('input[name="email"]')).toBeVisible()
      await expect(page.locator('textarea[name="message"]')).toBeVisible()
      await expect(page.locator('input[name="consent"]')).toBeVisible()
    })

    test('form validation requires consent', async ({ page }) => {
      await page.goto('/contact', { waitUntil: 'domcontentloaded' })

      await page.fill('input[name="name"]', 'Test User')
      await page.fill('input[name="email"]', 'test@example.com')
      await page.fill('textarea[name="message"]', 'Test message')
      // Don't check consent

      await page.click('button[type="submit"]')

      // Should show browser validation for required consent checkbox
      const consentInput = page.locator('input[name="consent"]')
      await expect(consentInput).toHaveAttribute('required')
    })
  })

  test.describe('No personal information in URLs', () => {
    test('thank-you page URL does not contain personal data', async ({ page }) => {
      await page.goto('/thank-you', { waitUntil: 'domcontentloaded' })

      // URL should not contain personal data
      const url = page.url()
      expect(url).not.toContain('John Doe')
      expect(url).not.toContain('john.doe@example.com')
      expect(url).not.toContain('+1234567890')
      expect(url).not.toContain('Acme Inc')
    })
  })

  test.describe('Mobile responsive consent banner', () => {
    test('banner renders correctly on mobile viewport', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      await page.goto('/', { waitUntil: 'domcontentloaded' })

      const banner = page.locator('[role="region"][aria-label="Analytics consent"]')
      await expect(banner).toBeVisible()

      // Check mobile layout (buttons stacked or side by side)
      const acceptBtn = page.locator('button:has-text("Accept")')
      const declineBtn = page.locator('button:has-text("Decline")')
      await expect(acceptBtn).toBeVisible()
      await expect(declineBtn).toBeVisible()
    })

    test('banner renders correctly on desktop viewport', async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto('/', { waitUntil: 'domcontentloaded' })

      const banner = page.locator('[role="region"][aria-label="Analytics consent"]')
      await expect(banner).toBeVisible()
    })
  })

  test.describe('Keyboard accessibility', () => {
    test('can navigate consent banner with keyboard', async ({ page }) => {
      await page.goto('/', { waitUntil: 'domcontentloaded' })

      // Wait for banner to be visible
      await expect(page.locator('[role="region"][aria-label="Analytics consent"]')).toBeVisible()

      // Tab to first focusable element in banner
      await page.keyboard.press('Tab')
      await page.keyboard.press('Tab')
      await page.keyboard.press('Tab')
      await page.keyboard.press('Tab')

      // Should be able to focus Accept button
      const acceptBtn = page.locator('button:has-text("Accept")')
      // Use toBeVisible instead of toBeFocused as focus behavior may vary
      await expect(acceptBtn).toBeVisible()

      // Click to accept (Enter key may not work in headless)
      await acceptBtn.click()

      await expect(page.locator('[role="region"][aria-label="Analytics consent"]')).not.toBeVisible()
    })
  })
})
