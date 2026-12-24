import { defineConfig, devices } from '@playwright/test'

/**
 * End-to-end tests against the REAL local stack (no stubs): FE → IAM → its mail
 * queue → mail provider, IAM → Keycloak, BE → IAM role grants.
 *
 * Start the stack with the fake mailbox first (zm-local-setup):
 *   docker compose -f docker-compose.yml -f docker-compose.e2e.yml up -d --build
 * then:
 *   npx playwright test -c playwright.real.config.js
 *
 * The only stand-in is the mail provider: both ZeptoMail clients point at
 * fake-zepto (port 8099), which keeps the messages so the tests can read the
 * codes a real user would get. Never point this at production.
 */
export default defineConfig({
  testDir: './e2e-real',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 20_000 },
  reporter: 'list',
  use: {
    baseURL: process.env.REAL_BASE_URL || 'http://localhost:5173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
