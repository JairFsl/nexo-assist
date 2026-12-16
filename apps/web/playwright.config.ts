import { fileURLToPath } from 'node:url'
import nextEnv from '@next/env'
import { defineConfig, devices } from '@playwright/test'
import { E2E_SESSION_SECRET } from './e2e/session-secret'

nextEnv.loadEnvConfig(
  fileURLToPath(new URL('../..', import.meta.url)),
  true,
  { info: () => undefined, error: console.error },
  true,
)

const port = 3100
const ticketsPort = 4100
const ticketsToken = 'e2e-tickets-token-0123456789'

const removeFile = (path: string) =>
  `node -e "require('node:fs').rmSync('${path}', { force: true })"`

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  workers: 4,
  expect: { timeout: 15_000 },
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
  webServer: [
    {
      command: `${removeFile('data/e2e-tickets.db')} && node --import tsx src/local.ts`,
      cwd: '../tickets-service',
      url: `http://localhost:${String(ticketsPort)}/health`,
      reuseExistingServer: false,
      env: {
        TICKETS_SERVICE_PORT: String(ticketsPort),
        TICKETS_SERVICE_TOKEN: ticketsToken,
        TICKETS_DB_URL: 'file:data/e2e-tickets.db',
        TICKETS_FAILURE_RATE: '0',
        TICKETS_LOST_RESPONSE_RATE: '0',
        TICKETS_LATENCY_MS: '0',
        TICKETS_OUTAGE_EVERY_S: '0',
      },
    },
    {
      command: `${removeFile('data/e2e-app.db')} && pnpm next build && pnpm next start --port ${String(port)}`,
      timeout: 240_000,
      url: `http://localhost:${String(port)}/entrar`,
      reuseExistingServer: false,
      env: {
        SESSION_SECRET: E2E_SESSION_SECRET,
        APP_DB_URL: 'file:data/e2e-app.db',
        TICKETS_SERVICE_URL: `http://localhost:${String(ticketsPort)}`,
        TICKETS_SERVICE_TOKEN: ticketsToken,
      },
    },
  ],
})
