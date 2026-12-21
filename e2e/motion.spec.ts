import { expect, test, type Locator, type Page } from '@playwright/test'

type MotionCall = { target: Element; options?: number | KeyframeAnimationOptions }

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const calls: MotionCall[] = []
    Object.assign(window, { __motionCalls: calls })
    const original = Element.prototype.animate
    Element.prototype.animate = function (frames, options) {
      calls.push({ target: this, options })
      return original.call(this, frames, options)
    }
  })
})

async function expectEntrance(locator: Locator) {
  await locator.scrollIntoViewIfNeeded()
  await expect(locator).toHaveAttribute('data-motion-state', /running|done/, { timeout: 5000 })
  const calls = await locator.evaluate((el) =>
    (window as unknown as { __motionCalls: MotionCall[] }).__motionCalls
      .filter((call) => call.target === el)
      .map((call) => typeof call.options === 'object' ? call.options.duration : call.options),
  )
  expect(calls.length, 'a real WAAPI entrance ran for this element').toBeGreaterThan(0)
  await expect(locator).toHaveAttribute('data-motion-state', 'done', { timeout: 10000 })
  await expect(locator).toBeVisible()
}

async function goto(page: Page, path: string) {
  await page.goto(path, { waitUntil: 'domcontentloaded' })
}

test('homepage hero copy and mockups have a real entrance sequence', async ({ page }) => {
  await goto(page, '/')
  await expectEntrance(page.locator('.enter').first())
  const poster = page.locator('.poster-hero .p-main')
  await expect(poster).toBeVisible()
  const motion = await poster.evaluate((el) => ({
    name: getComputedStyle(el).animationName,
    duration: getComputedStyle(el).animationDuration,
  }))
  expect(motion.name).toContain('poster-main-enter')
  expect(motion.name).toContain('poster-main-float')
  expect(motion.duration).not.toBe('0s')
})

test('service cards reveal at runtime and sibling entrances are staggered', async ({ page }) => {
  await goto(page, '/services')
  const cards = page.locator('main .reveal')
  await expectEntrance(cards.first())
  await cards.first().hover()
  await expect.poll(async () => cards.first().evaluate((el) => getComputedStyle(el).transform)).not.toBe('matrix(1, 0, 0, 1, 0, 0)')
  const target = cards.nth(3)
  await target.scrollIntoViewIfNeeded()
  await expect(target).toHaveAttribute('data-motion-state', /running|done/)
  const delays = await cards.evaluateAll((els) => els.slice(3, 7).flatMap((el) =>
    (window as unknown as { __motionCalls: MotionCall[] }).__motionCalls
      .filter((call) => call.target === el && typeof call.options === 'object')
      .map((call) => Number((call.options as KeyframeAnimationOptions).delay ?? 0)),
  ))
  expect(new Set(delays).size, 'siblings do not all share one animation delay').toBeGreaterThan(1)
  await expect(target).toHaveAttribute('data-motion-state', 'done')
})

test('inner page headers choreograph eyebrow, heading, and lead', async ({ page }) => {
  await goto(page, '/pricing')
  const eyebrow = page.locator('main [data-motion="enter"]').first()
  await expectEntrance(eyebrow)
  const heading = page.locator('main h1[data-motion="enter"]')
  await expect(heading).toHaveAttribute('data-motion-state', /running|done/)
  await expect(heading).toBeVisible()
})

test('homepage service accordion transitions its content', async ({ page }) => {
  await goto(page, '/')
  const tab = page.locator('#service-tab-1')
  await tab.scrollIntoViewIfNeeded()
  await tab.click()
  await expect(tab).toHaveAttribute('aria-expanded', 'true')
  const body = page.locator('#service-panel-1')
  await expect(body).toHaveCSS('grid-template-rows', /1fr|px/)
  const inner = body.locator(':scope > div')
  const duration = await inner.evaluate((el) => getComputedStyle(el).transitionDuration)
  expect(duration).not.toBe('0s')
})

test('homepage process line draws and nodes activate in sequence', async ({ page }) => {
  await goto(page, '/')
  const track = page.locator('#process .track')
  await track.scrollIntoViewIfNeeded()
  await expect(track).toBeVisible()
  await expect.poll(async () => track.evaluate((el) => getComputedStyle(el).transform)).not.toBe('matrix(1, 0, 0, 1, 0, 0)')
  const nodes = page.locator('#process .process-node')
  await expect(nodes).toHaveCount(4)
  await expectEntrance(page.locator('#process [data-motion]').first())
})

test('pricing cards lift and feature lists enter without animating price digits', async ({ page }) => {
  await goto(page, '/pricing')
  const card = page.locator('.price-card').first()
  await card.scrollIntoViewIfNeeded()
  await card.hover()
  await expect.poll(async () => card.evaluate((el) => getComputedStyle(el).transform)).not.toBe('none')
  const feature = card.locator('li[data-motion]').first()
  await expectEntrance(feature)
  const priceAnimation = await card.locator('p').filter({ hasText: '₹' }).first().evaluate((el) => getComputedStyle(el).animationName)
  expect(priceAnimation).toBe('none')
})

test('approach process track and step content become active on scroll', async ({ page }) => {
  await goto(page, '/approach')
  const track = page.locator('.track').first()
  await track.scrollIntoViewIfNeeded()
  await expect.poll(async () => track.evaluate((el) => getComputedStyle(el).transform)).not.toBe('matrix(1, 0, 0, 1, 0, 0)')
  await expectEntrance(page.locator('main .reveal').first())
})

test('work demo views transition and the before/after slider stays keyboard-operable', async ({ page }) => {
  await goto(page, '/work')
  const viewer = page.locator('.demo-viewer').first()
  await expect(page.locator('html')).toHaveAttribute('data-motion-controller', 'ready')
  await viewer.scrollIntoViewIfNeeded()
  await viewer.locator('input[data-tab="1"] + label').click()
  await expect(viewer.locator('input[data-tab="1"]')).toBeChecked()
  const panel = viewer.locator('[data-panel="1"]')
  await expect(panel).toBeVisible()
  expect(await panel.evaluate((el) => getComputedStyle(el).animationName)).toContain('panel-in')
  const slider = page.locator('.ba-input')
  await slider.focus()
  await page.keyboard.press('ArrowRight')
  await expect(slider).toHaveAttribute('aria-valuetext', /51% listing, 49% finished site/)
})

test('homepage portfolio changes visual and detail states with a transition', async ({ page }) => {
  await goto(page, '/')
  const next = page.getByRole('button', { name: 'Next project' })
  await next.scrollIntoViewIfNeeded()
  await next.click()
  const detail = page.locator('[data-gallery-detail]')
  await expect(detail).toContainText('Thali House')
  expect(await detail.evaluate((el) => getComputedStyle(el).animationName)).toContain('studio-swap')
})

test('homepage FAQ answer animates when expanded', async ({ page }) => {
  await goto(page, '/')
  const faq = page.locator('details.group\\/faq').first()
  await faq.scrollIntoViewIfNeeded()
  await faq.locator('summary').click()
  await expect(faq).toHaveAttribute('open', '')
  expect(await faq.locator('.faq-answer').evaluate((el) => getComputedStyle(el).animationName)).toContain('faq-answer-in')
})

test('guided WhatsApp selection and step changes give feedback', async ({ page }) => {
  await goto(page, '/whatsapp')
  const choice = page.locator('[data-enquiry] [role="radio"]').first()
  await choice.scrollIntoViewIfNeeded()
  await choice.click()
  await expect(choice).toHaveAttribute('aria-checked', 'true')
  await page.locator('[data-enquiry] button').filter({ hasText: 'Continue' }).click()
  const step = page.locator('[data-enquiry] .studio-swap').first()
  await expect(step).toContainText('Tell us about the business.')
  expect(await step.evaluate((el) => getComputedStyle(el).animationName)).toContain('studio-swap')
  const field = page.locator('#category, [id$="-cat"]').first()
  expect(await field.evaluate((el) => getComputedStyle(el).transitionDuration)).not.toBe('0s')
})

test('reduced motion exposes complete content without entrances or ambient loops', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await goto(page, '/')
  await expect(page.locator('h1')).toBeVisible()
  await expect(page.locator('html')).not.toHaveAttribute('data-motion-controller', 'ready')
  await expect(page.locator('.poster-hero .p-main')).toHaveCSS('animation-name', 'none')
  expect(await page.locator('.hero-room').first().evaluate((el) => getComputedStyle(el, '::before').animationName)).toBe('none')
})

test('client-side navigation initializes reveals on the destination route', async ({ page }) => {
  await goto(page, '/')
  const mobile = (page.viewportSize()?.width ?? 1440) < 768
  if (mobile) await page.getByRole('button', { name: 'Open menu' }).click()
  await page.getByRole('link', { name: 'Services', exact: true }).first().click()
  await expect(page).toHaveURL(/\/services$/)
  await expectEntrance(page.locator('main .reveal').first())
  if (mobile) await page.getByRole('button', { name: 'Open menu' }).click()
  await page.getByRole('link', { name: 'Approach', exact: true }).first().click()
  await expect(page).toHaveURL(/\/approach$/)
  await expect(page.locator('h1')).toBeVisible()
})

test('no content remains hidden after hydration on any main route', async ({ page }) => {
  for (const route of ['/', '/services', '/approach', '/pricing', '/work', '/contact', '/whatsapp', '/privacy', '/terms']) {
    await goto(page, route)
    await page.waitForTimeout(1200)
    const hidden = await page.locator('.reveal, .reveal-media, .reveal-side, .reveal-side-right, [data-motion]').evaluateAll((els) =>
      els.filter((el) => {
        if (el.closest('.demo-viewer') || el.closest('details:not([open])') || el.getAttribute('data-motion-state') === 'running') return false
        const style = getComputedStyle(el)
        return style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) === 0
      }).length,
    )
    expect(hidden, `${route} has motion-hidden content`).toBe(0)
  }
})

test('mobile keeps motion, readable content, and no horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await goto(page, '/')
  await expectEntrance(page.locator('.enter').first())
  await goto(page, '/services')
  await expectEntrance(page.locator('main .reveal').first())
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
  expect(overflow).toBe(false)
})

test('no-JavaScript fallback leaves hero, headers, and reveal content visible', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1366, height: 900 } })
  const page = await context.newPage()
  await page.goto('http://localhost:3210/services', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('h1')).toBeVisible()
  await expect(page.locator('main .reveal').first()).toBeVisible()
  await page.goto('http://localhost:3210/', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('h1')).toBeVisible()
  await expect(page.locator('.poster-hero .p-main')).toBeVisible()
  await context.close()
})
