import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const TOKEN = 'index-test-token-123456'
let folder: string

beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'tickets-index-'))
  process.env.TICKETS_DB_URL = `file:${join(folder, 'tickets.db')}`
  process.env.TICKETS_SERVICE_TOKEN = TOKEN
})

afterAll(async () => {
  await rm(folder, { recursive: true, force: true })
})

describe('serverless entry', () => {
  it('opens the database on the first request and serves the API', async () => {
    const { default: app } = await import('./index')
    expect((await app.request('/health')).status).toBe(200)
    const response = await app.request('/employees/ana.souza/tickets', {
      headers: { Authorization: `Bearer ${TOKEN}` },
    })
    expect(response.status).toBe(200)
    const body = (await response.json()) as { tickets: unknown[] }
    expect(body.tickets.length).toBeGreaterThan(0)
  })
})
