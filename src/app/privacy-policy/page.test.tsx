import React from 'react'
import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import PrivacyPage from './page'
import { CONSENT_VERSION } from '@/lib/enquiry'

describe('PrivacyPage', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('dates the notice and names the live CTA identifiers', () => {
    vi.stubEnv('NEXT_PUBLIC_GA_ID', 'G-TEST123456')
    render(<PrivacyPage />)

    expect(screen.getByText(/Last updated:/)).toHaveTextContent('Last updated: 20 December 2026')
    expect(screen.getByText(/Last updated:/)).toHaveTextContent('privacy-2026-12-20')
    expect(screen.getByText(/hero_primary/)).toHaveTextContent('hero_primary')
    expect(screen.getByText(/hero_secondary/)).toHaveTextContent('hero_secondary')
    expect(screen.getByText(/nav_cta/)).toHaveTextContent('nav_cta')
    expect(screen.getByText(/services_cta/)).toHaveTextContent('services_cta')
    expect(screen.getByText(/work_cta/)).toHaveTextContent('work_cta')
  })

  it('stamps the same policy version the consent record stores', () => {
    // The /privacy-policy version stamp and CONSENT_VERSION (route + Apps Script)
    // are one contract; this fails if either side is bumped without the other.
    render(<PrivacyPage />)
    expect(screen.getByText(/Last updated:/)).toHaveTextContent(CONSENT_VERSION)
  })

  it('covers WhatsApp and links the privacy email as a working mailto', () => {
    render(<PrivacyPage />)

    expect(screen.getByRole('heading', { name: /WhatsApp/ })).toBeInTheDocument()
    const links = screen.getAllByRole('link', { name: 'hello@websellpro.si' })
    expect(links.length).toBeGreaterThan(0)
    for (const link of links) {
      expect(link).toHaveAttribute('href', 'mailto:hello@websellpro.si')
    }
  })
})
