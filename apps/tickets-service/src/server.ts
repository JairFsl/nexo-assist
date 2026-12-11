import { serve } from '@hono/node-server'
import { count } from 'drizzle-orm'
import { createApp } from './app'
import { openDatabase } from './db/client'
import { tickets } from './db/schema'
import { loadEnv } from './env'
import { seedDatabase } from './seed'
import { createTicketStore } from './store'

const env = loadEnv()
const db = await openDatabase(env.TICKETS_DB_URL, env.TICKETS_DB_AUTH_TOKEN)

const [existing] = await db.select({ total: count() }).from(tickets)
if (!existing?.total) {
  await seedDatabase(db)
  console.info('Banco de chamados vazio: dados de exemplo criados.')
}

const app = createApp({
  store: createTicketStore(db),
  token: env.TICKETS_SERVICE_TOKEN,
  chaos: {
    failureRate: env.TICKETS_FAILURE_RATE,
    lostResponseRate: env.TICKETS_LOST_RESPONSE_RATE,
    latencyMs: env.TICKETS_LATENCY_MS,
    outageEverySeconds: env.TICKETS_OUTAGE_EVERY_S,
    outageDurationSeconds: env.TICKETS_OUTAGE_DURATION_S,
  },
})

const server = serve({ fetch: app.fetch, port: env.TICKETS_SERVICE_PORT }, ({ port }) => {
  console.info(`Serviço de chamados em http://localhost:${port}`)
})

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => server.close(() => process.exit(0)))
}
