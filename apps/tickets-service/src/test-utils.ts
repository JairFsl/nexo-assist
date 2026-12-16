import type { CreateTicketInput } from '@nexo/domain'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApp, type AppOptions } from './http'
import { openDatabase } from './db/client'
import { seedDatabase } from './seed'
import { createTicketStore } from './store'

export { NO_CHAOS, type ChaosOptions } from './chaos'

export const TEST_TOKEN = 'test-token-0123456789'
export const NOW = new Date('2026-10-21T12:43:00Z')

export const VPN_TICKET = {
  type: 'INC',
  title: 'VPN não conecta no notebook — erro 809',
  description: 'Desde ontem o notebook (Windows 11) não conecta na VPN e mostra o erro 809.',
  category: 'rede_vpn',
  priority: 'alta',
  impact: 'individual',
} as const satisfies CreateTicketInput

/** Seeded service on a throwaway SQLite file, with a fixed clock. */
export async function createTestService({
  clock = () => NOW,
  ...options
}: Omit<AppOptions, 'store' | 'token'> & { clock?: () => Date } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'nexo-tickets-'))
  const db = await openDatabase(`file:${join(dir, 'tickets.db')}`)
  await seedDatabase(db, NOW)
  const app = createApp({ ...options, store: createTicketStore(db, clock), token: TEST_TOKEN })

  return {
    app,
    request(
      path: string,
      init: Omit<RequestInit, 'headers'> & {
        json?: unknown
        key?: string
        headers?: Record<string, string>
      } = {},
    ) {
      const { json, key, headers, ...rest } = init
      return app.request(path, {
        ...rest,
        ...(json !== undefined && { method: rest.method ?? 'POST', body: JSON.stringify(json) }),
        headers: {
          authorization: `Bearer ${TEST_TOKEN}`,
          'content-type': 'application/json',
          ...(key && { 'idempotency-key': key }),
          ...headers,
        },
      })
    },
    close() {
      db.$client.close()
      rmSync(dir, { recursive: true, force: true })
    },
  }
}
