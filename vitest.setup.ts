import { vi, beforeEach, afterEach } from 'vitest'
import '@testing-library/jest-dom/vitest'
import React from 'react'
import { mockGtag, mockDataLayer, setupTestEnvironment } from '@/lib/test-utils'

// Make React globally available for automatic JSX runtime
global.React = React

beforeEach(() => {
  vi.clearAllMocks()
  mockDataLayer.length = 0
  setupTestEnvironment()
})

afterEach(() => {
  vi.resetAllMocks()
})

// Export mocks for test assertions
export { mockGtag, mockDataLayer }