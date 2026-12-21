import React from 'react'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import DataDeletionPage from './page'

describe('DataDeletionPage', () => {
  it('gives a working request address and dates the instructions', () => {
    render(<DataDeletionPage />)

    const links = screen.getAllByRole('link', { name: 'hello@websellpro.si' })
    expect(links.length).toBeGreaterThan(0)
    for (const link of links) {
      expect(link).toHaveAttribute('href', 'mailto:hello@websellpro.si')
    }
    expect(screen.getByText(/Last updated:/)).toHaveTextContent('data-deletion-2026-12-20')
  })

  it('is honest about manual handling and Meta revocation', () => {
    render(<DataDeletionPage />)

    expect(screen.getAllByText(/no automated deletion/i).length).toBeGreaterThan(0)
    expect(
      screen.getByRole('heading', { name: /Revoking access in Meta is not the same as deletion/ }),
    ).toBeInTheDocument()
  })
})