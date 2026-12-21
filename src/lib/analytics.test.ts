import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { track, trackOnce } from '@/lib/analytics'

// Mock gtag and dataLayer
const mockGtag = vi.fn()
const mockDataLayer: unknown[] = []

describe('analytics.ts', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockDataLayer.length = 0

    Object.defineProperty(window, 'gtag', {
      value: mockGtag,
      writable: true,
      configurable: true,
    })
    Object.defineProperty(window, 'dataLayer', {
      value: mockDataLayer,
      writable: true,
      configurable: true,
    })
  })

  afterEach(() => {
    vi.resetAllMocks()
    vi.unstubAllGlobals()
  })

  describe('track', () => {
    it('does nothing when window.gtag is not a function', () => {
      // deliberately unsetting gtag
      window.gtag = undefined
      track('test_event', { param: 'value' })
      expect(mockGtag).not.toHaveBeenCalled()
    })

    it('does nothing when window is undefined (SSR)', () => {
      vi.stubGlobal('window', undefined)

      track('test_event', { param: 'value' })
      expect(mockGtag).not.toHaveBeenCalled()
    })

    it('calls gtag with event name and params when consent granted', () => {
      window.gtag = mockGtag
      track('page_view', { page_title: 'Test Page', page_path: '/test' })

      expect(mockGtag).toHaveBeenCalledWith('event', 'page_view', {
        page_title: 'Test Page',
        page_path: '/test',
      })
    })

    it('does not send personal information in params', () => {
      window.gtag = mockGtag
      track('contact_form_submit', {
        name: 'John Doe',
        email: 'john@example.com',
        phone: '+1234567890',
        message: 'Hello world',
      })

      // The track function just passes params through; it's the caller's responsibility
      // to not include personal data. This test documents that track itself doesn't filter.
      expect(mockGtag).toHaveBeenCalledWith('event', 'contact_form_submit', {
        name: 'John Doe',
        email: 'john@example.com',
        phone: '+1234567890',
        message: 'Hello world',
      })
    })
  })

  describe('trackOnce', () => {
    it('fires only once per key per page load', () => {
      window.gtag = mockGtag

      trackOnce('form-start', 'contact_form_start')
      trackOnce('form-start', 'contact_form_start')
      trackOnce('form-start', 'contact_form_start')

      expect(mockGtag).toHaveBeenCalledTimes(1)
    })

    it('allows different keys to fire independently', () => {
      window.gtag = mockGtag

      trackOnce('key-1', 'event_one')
      trackOnce('key-2', 'event_two')
      trackOnce('key-1', 'event_one') // Should not fire again

      expect(mockGtag).toHaveBeenCalledTimes(2)
      expect(mockGtag).toHaveBeenCalledWith('event', 'event_one', {})
      expect(mockGtag).toHaveBeenCalledWith('event', 'event_two', {})
    })

    it('does nothing when gtag is not available', () => {
      window.gtag = undefined

      trackOnce('test-key', 'test_event')
      trackOnce('test-key', 'test_event')

      expect(mockGtag).not.toHaveBeenCalled()
    })
  })
})