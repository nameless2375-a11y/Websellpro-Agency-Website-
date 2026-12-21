import React from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import RootChrome from '@/components/layout/RootChrome'

let mockPathname = '/'
vi.mock('next/navigation', () => ({ usePathname: () => mockPathname }))
vi.mock('@/components/layout/Navigation', () => ({ default: () => <div>Agency navigation</div> }))
vi.mock('@/components/layout/Footer', () => ({ default: () => <div>Agency footer</div> }))
vi.mock('@/components/layout/Analytics', () => ({ default: () => <div>Agency analytics</div> }))
vi.mock('@/components/motion/MotionController', () => ({ default: () => <div>Agency motion</div> }))
vi.mock('@/components/layout/JsonLd', () => ({ default: () => <div>Agency schema</div> }))

describe('RootChrome', () => {
  it('keeps agency chrome on existing agency routes', () => {
    mockPathname = '/contact'
    render(<RootChrome schema={{}}><div>Agency page</div></RootChrome>)

    expect(screen.getByText('Agency navigation')).toBeInTheDocument()
    expect(screen.getByText('Agency footer')).toBeInTheDocument()
    expect(screen.getByText('Agency analytics')).toBeInTheDocument()
    expect(screen.getByText('Agency motion')).toBeInTheDocument()
    expect(screen.getByText('Agency schema')).toBeInTheDocument()
    expect(screen.getByRole('main')).toHaveTextContent('Agency page')
  })

  it('omits all agency chrome on Fit Theories routes', () => {
    mockPathname = '/fit-theories-demo/membership'
    render(<RootChrome schema={{}}><div>Prospect page</div></RootChrome>)

    expect(screen.getByText('Prospect page')).toBeInTheDocument()
    expect(screen.queryByText('Agency navigation')).not.toBeInTheDocument()
    expect(screen.queryByText('Agency footer')).not.toBeInTheDocument()
    expect(screen.queryByText('Agency analytics')).not.toBeInTheDocument()
    expect(screen.queryByText('Agency motion')).not.toBeInTheDocument()
    expect(screen.queryByText('Agency schema')).not.toBeInTheDocument()
  })
})
