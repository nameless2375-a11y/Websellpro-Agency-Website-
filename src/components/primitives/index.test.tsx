import React from 'react'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Button, TextLink } from './index'

describe('CTA primitives', () => {
  it('emits only an explicitly assigned CTA identifier', () => {
    render(
      <>
        <Button href="/contact" cta="hero_primary">Start a project</Button>
        <Button href="/services">See the services</Button>
      </>
    )

    expect(screen.getByRole('link', { name: 'Start a project' })).toHaveAttribute(
      'data-cta',
      'hero_primary'
    )
    expect(screen.getByRole('link', { name: 'See the services' })).not.toHaveAttribute('data-cta')
  })

  it('does not derive a CTA identifier from visible link text', () => {
    render(<TextLink href="/work">Explore our work</TextLink>)

    expect(screen.getByRole('link', { name: 'Explore our work' })).not.toHaveAttribute('data-cta')
  })

  it('keeps the typed CTA identifier authoritative over forwarded data attributes', () => {
    render(
      <Button href="/contact" cta="hero_primary" {...{ 'data-cta': 'not_allowed' }}>
        Start a project
      </Button>
    )

    expect(screen.getByRole('link', { name: 'Start a project' })).toHaveAttribute(
      'data-cta',
      'hero_primary'
    )
  })
})
