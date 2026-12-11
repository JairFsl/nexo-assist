import { defineConfig, devices } from '@playwright/test'
import { E2E_SESSION_SECRET } from './e2e/session-secret'

const port = 3100

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: {
    command: `pnpm next dev --port ${port}`,
    url: `http://localhost:${port}/entrar`,
    reuseExistingServer: false,
    env: { SESSION_SECRET: E2E_SESSION_SECRET },
  },
})
