import { vi } from 'vitest'

// Mock gtag and dataLayer - single source of truth for tests
export const mockGtag = vi.fn()
export const mockDataLayer: unknown[] = []

// Re-export vitest utilities for convenience
export { vi, describe, it, expect, beforeEach, afterEach } from 'vitest'
export { render, screen, fireEvent, waitFor } from '@testing-library/react'
export { MemoryRouter, Routes, Route } from 'react-router-dom'

// Setup function to be called in vitest.setup.ts or test files
export function setupTestEnvironment() {
  // Browser mocks only exist under jsdom/happy-dom; Node-env suites (e.g. Neon) have no window.
  if (typeof window === 'undefined' || typeof document === 'undefined') return
  // Reset window.gtag and dataLayer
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

  // Mock localStorage
  const localStorageMock = {
    getItem: vi.fn(),
    setItem: vi.fn(),
    removeItem: vi.fn(),
    clear: vi.fn(),
  }
  Object.defineProperty(window, 'localStorage', {
    value: localStorageMock,
    writable: true,
    configurable: true,
  })

  // Mock sessionStorage
  const sessionStorageMock = {
    getItem: vi.fn(),
    setItem: vi.fn(),
    removeItem: vi.fn(),
    clear: vi.fn(),
  }
  Object.defineProperty(window, 'sessionStorage', {
    value: sessionStorageMock,
    writable: true,
    configurable: true,
  })

  // Mock location
  Object.defineProperty(window, 'location', {
    value: {
      origin: 'https://www.websellpro.si',
      pathname: '/',
      href: 'https://www.websellpro.si/',
    },
    writable: true,
    configurable: true,
  })

  // Mock document.title
  Object.defineProperty(document, 'title', {
    value: 'WebSellPro — A web studio for businesses beyond templates',
    writable: true,
    configurable: true,
  })

  // Mock navigator
  Object.defineProperty(window, 'navigator', {
    value: {
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    },
    writable: true,
    configurable: true,
  })

  // Mock matchMedia
  Object.defineProperty(window, 'matchMedia', {
    value: vi.fn().mockImplementation((query) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
    writable: true,
    configurable: true,
  })
}