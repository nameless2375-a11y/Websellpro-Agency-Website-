import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

// HeroStudio pulls in the 3D hero scene (three.js), which does not run in jsdom.
// Mock the dynamic scene and its wrapper so only the hero copy and CTAs render.
vi.mock('next/dynamic', () => ({
  default: () => () => <div data-testid="hero-scene" />,
}))
vi.mock('@/components/three/LazyScene', () => ({
  default: () => <div data-testid="lazy-scene" />,
}))

import HeroStudio from '@/components/studio/HeroStudio'

const HERO_DEMOS = [
  { slug: 'kettle-and-kiln', name: 'Kettle & Kiln', category: 'Café', kind: 'Cafe website', url: 'https://example.com/kettle-and-kiln', host: 'example.com' },
]

describe('hero CTAs', () => {
  it('renders Start your project linking to /contact', () => {
    render(<HeroStudio items={HERO_DEMOS} />)

    const link = screen.getByRole('link', { name: /Start your project/i })
    expect(link).toHaveAttribute('href', '/contact')
    expect(link).toHaveAttribute('data-cta', 'hero_primary')
    expect(link).toHaveClass('s-btn--primary')
  })

  it('renders Chat on WhatsApp linking to /whatsapp with the WhatsApp icon', () => {
    render(<HeroStudio items={HERO_DEMOS} />)

    const link = screen.getByRole('link', { name: /Chat on WhatsApp/i })
    expect(link).toHaveAttribute('href', '/whatsapp')
    expect(link).toHaveClass('s-btn--ghost')
    expect(link.querySelector('[data-testid="hero-scene"], svg')).toBeTruthy()
    expect(screen.getByTestId('lazy-scene')).not.toHaveAttribute('hidden')
  })

  it('keeps See prices & packages linking to /pricing', () => {
    render(<HeroStudio items={HERO_DEMOS} />)

    const link = screen.getByRole('link', { name: /See prices & packages/i })
    expect(link).toHaveAttribute('href', '/pricing')
    expect(link).toHaveAttribute('data-cta', 'hero_secondary')
  })

  it('no longer links Start your project to #start', () => {
    render(<HeroStudio items={HERO_DEMOS} />)

    expect(screen.queryByRole('link', { name: /Start your project/i })).not.toHaveAttribute(
      'href',
      '#start',
    )
  })
})
