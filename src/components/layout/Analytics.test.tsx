import React from 'react'
import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import Analytics from '@/components/layout/Analytics'
import { mockDataLayer } from '@/lib/test-utils'
import { track } from '@/lib/analytics'

// Mock next/navigation - configurable via mockCurrentPath
let mockCurrentPath = '/'
vi.mock('next/navigation', () => ({
  usePathname: () => mockCurrentPath,
}))

// Mock next/script
vi.mock('next/script', () => ({
  // eslint-disable-next-line @next/next/no-sync-scripts -- Test-only mock of Next Script.
  default: ({ src }: { src: string }) => <script data-testid="ga-script" src={src} />,
}))

// Mock lib/attribution
vi.mock('@/lib/attribution', () => ({
  captureAttribution: vi.fn(),
  utmQuery: () => '',
}))

// Mock lib/analytics while preserving the CTA contract helpers.
vi.mock('@/lib/analytics', async () => {
  const actual = await vi.importActual<typeof import('@/lib/analytics')>('@/lib/analytics')
  return { ...actual, track: vi.fn() }
})

// Mock process.env
const originalEnv = { ...process.env }

describe('Analytics Component', () => {
  beforeEach(() => {
    process.env = { ...originalEnv }
    delete process.env.NEXT_PUBLIC_GA_ID
    vi.clearAllMocks()
    mockDataLayer.length = 0
    mockCurrentPath = '/'
  })

  afterEach(() => {
    process.env = originalEnv
    vi.resetAllMocks()
  })

  const renderAnalytics = (pathname = '/', gaId?: string) => {
    mockCurrentPath = pathname
    if (gaId) {
      process.env.NEXT_PUBLIC_GA_ID = gaId
    }
    return render(
      <MemoryRouter initialEntries={[pathname]}>
        <Routes>
          <Route path="/*" element={<Analytics />} />
        </Routes>
      </MemoryRouter>
    )
  }

  describe('Analytics disabled when Measurement ID is missing', () => {
    it('renders null when NEXT_PUBLIC_GA_ID is not set', () => {
      renderAnalytics('/')
      expect(screen.queryByRole('region', { name: /analytics consent/i })).not.toBeInTheDocument()
      expect(screen.queryByTestId('ga-script')).not.toBeInTheDocument()
    })

    it('does not initialize gtag when ID is missing', () => {
      renderAnalytics('/')
      expect(track).not.toHaveBeenCalled()
    })
  })

  describe('Consent behavior', () => {
    const GA_ID = 'G-TEST123456'

    beforeEach(() => {
      vi.mocked(localStorage.getItem).mockReturnValue(null)
    })

    it('shows consent banner when ID is set and no consent stored', async () => {
      renderAnalytics('/', GA_ID)
      await waitFor(() => {
        expect(screen.getByRole('region', { name: /analytics consent/i })).toBeVisible()
      })
      expect(screen.getByText('Accept')).toBeVisible()
      expect(screen.getByText('Decline')).toBeVisible()
      expect(screen.getByRole('link', { name: /privacy/i })).toBeVisible()
    })

    it('does not load GA script before consent', async () => {
      renderAnalytics('/', GA_ID)
      await waitFor(() => {
        expect(screen.queryByRole('region', { name: /analytics consent/i })).toBeInTheDocument()
      })
      expect(screen.queryByTestId('ga-script')).not.toBeInTheDocument()
      expect(track).not.toHaveBeenCalled()
    })

    it('loads GA script and initializes gtag after Accept', async () => {
      renderAnalytics('/', GA_ID)
      await waitFor(() => {
        expect(screen.getByRole('region', { name: /analytics consent/i })).toBeVisible()
      })

      const acceptButton = screen.getByText('Accept')
      fireEvent.click(acceptButton)

      await waitFor(() => {
        expect(screen.queryByRole('region', { name: /analytics consent/i })).not.toBeInTheDocument()
      })

      expect(screen.getByTestId('ga-script')).toBeInTheDocument()
      // The component initializes its own gtag internally, check track for page_view
      await waitFor(() => {
        expect(track).toHaveBeenCalledWith('page_view', expect.objectContaining({
          page_path: '/',
        }))
      })
    })

    it('does not load GA script after Decline', async () => {
      renderAnalytics('/', GA_ID)
      await waitFor(() => {
        expect(screen.getByRole('region', { name: /analytics consent/i })).toBeVisible()
      })

      const declineButton = screen.getByText('Decline')
      fireEvent.click(declineButton)

      await waitFor(() => {
        expect(screen.queryByRole('region', { name: /analytics consent/i })).not.toBeInTheDocument()
      })

      expect(screen.queryByTestId('ga-script')).not.toBeInTheDocument()
      expect(track).not.toHaveBeenCalled()
    })

    it('persists consent choice in localStorage', async () => {
      const setItemSpy = vi.spyOn(window.localStorage, 'setItem')
      renderAnalytics('/', GA_ID)
      await waitFor(() => {
        expect(screen.getByRole('region', { name: /analytics consent/i })).toBeVisible()
      })

      fireEvent.click(screen.getByText('Accept'))

      await waitFor(() => {
        expect(setItemSpy).toHaveBeenCalledWith('wsp-analytics-consent', 'granted')
      })

      // Test decline
      vi.clearAllMocks()
      renderAnalytics('/', GA_ID)
      await waitFor(() => {
        expect(screen.getByRole('region', { name: /analytics consent/i })).toBeVisible()
      })
      fireEvent.click(screen.getByText('Decline'))

      await waitFor(() => {
        expect(setItemSpy).toHaveBeenCalledWith('wsp-analytics-consent', 'denied')
      })
    })

    it('respects stored consent on return visit', async () => {
      vi.mocked(localStorage.getItem).mockReturnValue('granted')
      renderAnalytics('/', GA_ID)
      await waitFor(() => {
        expect(screen.getByTestId('ga-script')).toBeInTheDocument()
      })

      expect(screen.queryByRole('region', { name: /analytics consent/i })).not.toBeInTheDocument()
    })

    it('respects stored decline on return visit', async () => {
      vi.mocked(localStorage.getItem).mockReturnValue('denied')
      renderAnalytics('/', GA_ID)
      await waitFor(() => {
        expect(screen.queryByRole('region', { name: /analytics consent/i })).not.toBeInTheDocument()
      })

      expect(screen.queryByTestId('ga-script')).not.toBeInTheDocument()
    })
  })

  describe('Page view tracking', () => {
    const GA_ID = 'G-TEST123456'

    beforeEach(() => {
      vi.mocked(localStorage.getItem).mockReturnValue('granted')
    })

    it('sends page_view on initial render with consent', async () => {
      renderAnalytics('/', GA_ID)
      await waitFor(() => {
        expect(screen.getByTestId('ga-script')).toBeInTheDocument()
      })

      await waitFor(() => {
        expect(track).toHaveBeenCalledWith('page_view', expect.objectContaining({
          page_title: 'WebSellPro — A web studio for businesses beyond templates',
          page_path: '/',
        }))
      })
    })

    it('does not send duplicate page_view for same path', async () => {
      const { rerender } = renderAnalytics('/', GA_ID)
      await waitFor(() => {
        expect(screen.getByTestId('ga-script')).toBeInTheDocument()
      })

      await waitFor(() => {
        expect(track).toHaveBeenCalledTimes(1)
      })

      // Re-render with same path
      rerender(
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route path="/*" element={<Analytics />} />
          </Routes>
        </MemoryRouter>
      )

      // Should not send again
      await waitFor(() => {
        expect(track).toHaveBeenCalledTimes(1)
      })
    })

    it('sends page_view on route change', async () => {
      const { rerender } = renderAnalytics('/', GA_ID)
      await waitFor(() => {
        expect(track).toHaveBeenCalledWith('page_view', expect.objectContaining({ page_path: '/' }))
      })

      mockCurrentPath = '/services'
      rerender(
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route path="/*" element={<Analytics />} />
          </Routes>
        </MemoryRouter>
      )

      await waitFor(() => {
        expect(track).toHaveBeenCalledWith('page_view', expect.objectContaining({ page_path: '/services' }))
      })
      expect(track).toHaveBeenCalledWith('service_page_view', { page_path: '/services' })
    })

    it('sends service_page_view when visiting /services', async () => {
      renderAnalytics('/services', GA_ID)
      await waitFor(() => {
        expect(screen.getByTestId('ga-script')).toBeInTheDocument()
      })

      // The component sends both page_view and service_page_view for /services
      await waitFor(() => {
        expect(track).toHaveBeenCalledWith('page_view', expect.objectContaining({
          page_path: '/services',
        }))
      })

      // Check that service_page_view was called (not necessarily last)
      await waitFor(() => {
        const calls = (track as Mock).mock.calls
        const servicePageViewCall = calls.find(call => call[0] === 'service_page_view')
        expect(servicePageViewCall).toBeDefined()
        if (!servicePageViewCall) throw new Error('service_page_view was not tracked')
        expect(servicePageViewCall[0]).toBe('service_page_view')
        expect(servicePageViewCall[1]).toEqual(expect.objectContaining({ page_path: '/services' }))
      })
    })
  })

  describe('Click tracking', () => {
    const GA_ID = 'G-TEST123456'

    beforeEach(() => {
      vi.mocked(localStorage.getItem).mockReturnValue('granted')
    })

    const clickLink = (href: string, dataset?: Record<string, string>) => {
      const link = document.createElement('a')
      link.href = href
      if (dataset) {
        Object.entries(dataset).forEach(([key, value]) => {
          link.dataset[key] = value
        })
      }
      document.body.appendChild(link)
      // Prevent default navigation which jsdom doesn't support
      link.addEventListener('click', (e) => e.preventDefault())
      fireEvent.click(link)
      return link
    }

    it('tracks whatsapp_click on wa.me links', async () => {
      renderAnalytics('/', GA_ID)
      await waitFor(() => {
        expect(screen.getByTestId('ga-script')).toBeInTheDocument()
      })

      clickLink('https://wa.me/1234567890')

      await waitFor(() => {
        expect(track).toHaveBeenCalledWith('whatsapp_click', { page: '/' })
      })
    })

    it('tracks email_click on mailto links', async () => {
      renderAnalytics('/contact', GA_ID)
      await waitFor(() => {
        expect(screen.getByTestId('ga-script')).toBeInTheDocument()
      })

      clickLink('mailto:test@example.com')

      await waitFor(() => {
        expect(track).toHaveBeenCalledWith('email_click', { page: '/' })
      })
    })

    it('tracks phone_click on tel links', async () => {
      renderAnalytics('/', GA_ID)
      await waitFor(() => {
        expect(screen.getByTestId('ga-script')).toBeInTheDocument()
      })

      clickLink('tel:+1234567890')

      await waitFor(() => {
        expect(track).toHaveBeenCalledWith('phone_click', { page: '/' })
      })
    })

    it('tracks cta_click on elements with data-cta', async () => {
      renderAnalytics('/', GA_ID)
      await waitFor(() => {
        expect(screen.getByTestId('ga-script')).toBeInTheDocument()
      })

      clickLink('/contact', { cta: 'hero_primary' })

      await waitFor(() => {
        expect(track).toHaveBeenCalledWith('cta_click', {
          cta: 'hero_primary',
          page: '/',
        })
      })
    })

    it('ignores CTA identifiers outside the controlled vocabulary', async () => {
      renderAnalytics('/', GA_ID)
      await waitFor(() => {
        expect(screen.getByTestId('ga-script')).toBeInTheDocument()
      })

      clickLink('/contact', { cta: 'pricing_cta' })

      await waitFor(() => {
        expect(track).not.toHaveBeenCalledWith('cta_click', expect.anything())
      })
    })

    it('tracks portfolio_open on elements with data-site', async () => {
      renderAnalytics('/work', GA_ID)
      await waitFor(() => {
        expect(screen.getByTestId('ga-script')).toBeInTheDocument()
      })

      clickLink('https://example.com', { site: 'kettle-and-kiln' })

      await waitFor(() => {
        expect(track).toHaveBeenCalledWith('portfolio_open', {
          site: 'kettle-and-kiln',
          page: '/',
        })
      })
    })

    it('does not track clicks without consent', async () => {
      vi.mocked(localStorage.getItem).mockReturnValue('denied')
      renderAnalytics('/', GA_ID)
      await waitFor(() => {
        expect(screen.queryByRole('region', { name: /analytics consent/i })).not.toBeInTheDocument()
      })

      clickLink('/contact', { cta: 'hero_primary' })

      await waitFor(() => {
        expect(track).not.toHaveBeenCalled()
      })
    })
  })
})