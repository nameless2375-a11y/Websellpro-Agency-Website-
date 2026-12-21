import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (relative: string) => readFileSync(join(process.cwd(), relative), 'utf8')

const home = read('src/app/page.tsx')
const hero = read('src/components/studio/HeroStudio.tsx')
const why = read('src/components/studio/WhyStudio.tsx')
const pricing = read('src/app/pricing/page.tsx')
const services = read('src/app/services/page.tsx')
const card = read('src/components/pricing/EngagementCard.tsx')
// Offer copy for the packages lives in content.ts (moved there in 54dfc84); the pages render it.
const content = read('src/lib/content.ts')

describe('package offer presentation', () => {
  it('keeps the homepage positioning and sends the two experiences to separate routes', () => {
    expect(hero).toContain('Websites That Actually Sell')
    expect(home).toContain('ENGAGEMENTS')
    expect(home).toContain('/pricing')
    expect(home).toContain('href="/contact"')
    expect(home).toContain('href="/whatsapp"')
    expect(home).not.toContain('EnquiryJourney')
    expect(why).toContain('ENGAGEMENTS.map')
    expect(why).not.toMatch(/tier\.primary/)
  })

  it('presents all three full packages with scope details and package CTAs', () => {
    expect(pricing).toContain('<EngagementCard tier={tier} full />')
    expect(pricing).not.toMatch(/₹4,999|Rs 4,999|₹4999/)
    expect(pricing).not.toMatch(/two engagement models/i)
    expect(content).toMatch(/consolidated revision/i)
    expect(pricing).toMatch(/third-party cost/i)
    expect(card).toContain('/contact?package=${tier.id}')
    expect(card).toContain('tier.pageLimit')
    expect(card).toContain('tier.delivery')
    expect(card).toContain('tier.revisions')
  })

  it('aligns services copy with the three packages and removes the old fixed price', () => {
    expect(services).toContain('ENGAGEMENTS')
    expect(services).not.toMatch(/₹4,999|Rs 4,999|₹4999/)
    expect(services).not.toMatch(/two engagement models/i)
    expect(services).toMatch(/two consolidated revision rounds/i)
  })
})
