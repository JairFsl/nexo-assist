import { count } from 'drizzle-orm'
import { isLocalDatabase, openDatabase } from './db/client'
import { tickets } from './db/schema'
import type { Env } from './env'
import { createApp } from './http'
import { seedDatabase } from './seed'
import { createTicketStore } from './store'

/** Opens the database and builds the HTTP app; a local, empty database gets the sample tickets. */
export async function createService(env: Env) {
  const db = await openDatabase(env.TICKETS_DB_URL, env.TICKETS_DB_AUTH_TOKEN)
  if (isLocalDatabase(env.TICKETS_DB_URL)) {
    const [existing] = await db.select({ total: count() }).from(tickets)
    if (!existing?.total) {
      await seedDatabase(db)
      console.info('Banco de chamados vazio: dados de exemplo criados.')
    }
  }
  return createApp({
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
}
