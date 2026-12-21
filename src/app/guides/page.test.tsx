import React from 'react'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import GuidesPage from './page'

describe('Guides landing page', () => {
  it('leads with one h1 and the editorial title', () => {
    render(<GuidesPage />)

    expect(screen.getByRole('heading', { level: 1, name: 'Guides & Insights' })).toBeInTheDocument()
  })

  it('features the published guide with a working internal link', () => {
    render(<GuidesPage />)

    const links = screen.getAllByRole('link', { name: /Website Development Cost in India/i })
    expect(links.length).toBeGreaterThan(0)
    for (const link of links) {
      expect(link).toHaveAttribute('href', '/guides/website-development-cost-in-india')
    }
  })

  it('does not invent an article count or reading time', () => {
    render(<GuidesPage />)

    expect(screen.queryByText(/\d+\s*min read/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/\d+\s*articles?/i)).not.toBeInTheDocument()
  })
})
