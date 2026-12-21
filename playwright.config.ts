import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  timeout: 120000,
  expect: {
    timeout: 15000,
  },
  reporter: 'html',
  use: {
    baseURL: 'http://localhost:3210',
    actionTimeout: 60000,
    navigationTimeout: 60000,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'mobile-chrome',
      use: { ...devices['Pixel 5'] },
    },
    {
      name: 'mobile-safari',
      use: { ...devices['iPhone 12'] },
    },
  ],
  webServer: {
    command: 'pnpm build && pnpm exec next start -p 3210',
    url: 'http://localhost:3210',
    reuseExistingServer: false,
    // The 2-core CI host can spend about five minutes compiling before the server starts.
    timeout: 600000,
    env: {
      NEXT_PUBLIC_GA_ID: 'G-TEST123456',
    },
  },
})