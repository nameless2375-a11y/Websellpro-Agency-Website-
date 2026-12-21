import { describe, expect, it } from 'vitest'
import { ENGAGEMENTS } from './content'

describe('website package contract', () => {
  it('publishes the three founder-approved packages in ladder order', () => {
    expect(ENGAGEMENTS.map((tier) => tier.id)).toEqual([
      'local-launch',
      'business-growth',
      'custom-studio',
    ])
    expect(ENGAGEMENTS.map((tier) => tier.kind)).toEqual([
      'Local Launch',
      'Business Growth',
      'Custom Studio',
    ])
    expect(ENGAGEMENTS.map((tier) => tier.price)).toEqual([
      '₹9,999',
      '₹19,999',
      'From ₹34,999',
    ])
  })

  it('states page limits, delivery expectations, revision limits and CTAs explicitly', () => {
    expect(ENGAGEMENTS.map((tier) => tier.pageLimit)).toEqual([
      'Up to 5 standard pages',
      'Up to 8 pages',
      'Scoped to the project',
    ])
    expect(ENGAGEMENTS.map((tier) => tier.delivery)).toEqual([
      '2–3 weeks after receiving required content and access',
      '3–4 weeks, subject to scope and content readiness',
      'Quoted after reviewing the project',
    ])
    for (const tier of ENGAGEMENTS) {
      expect(tier.revisions).toBe('Two consolidated revision rounds within the agreed scope')
      expect(tier.ctaLabel.length).toBeGreaterThan(0)
      expect(tier.primary).toBe(false)
    }
  })

  it('distinguishes template-based packages from custom work and states exclusions', () => {
    expect(ENGAGEMENTS[0].body).toMatch(/template system/i)
    expect(ENGAGEMENTS[1].body).toMatch(/customization/i)
    expect(ENGAGEMENTS[2].body).toMatch(/custom information architecture/i)
    expect(ENGAGEMENTS[2].body).not.toMatch(/template/i)
    for (const tier of ENGAGEMENTS) {
      expect(tier.extras).toMatch(/domain registration/i)
      expect(tier.extras).toMatch(/paid hosting/i)
      expect(tier.extras).toMatch(/paid directly/i)
    }
  })
})
