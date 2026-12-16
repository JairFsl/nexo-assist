import { openDatabase } from '../db/client'
import { loadEnv } from '../env'
import { seedDatabase } from '../seed'

const env = loadEnv()
const db = await openDatabase(env.TICKETS_DB_URL, env.TICKETS_DB_AUTH_TOKEN, { migrateNow: true })
const seed = await seedDatabase(db)
console.info(
  `Chamados recriados: ${seed.tickets.length} chamados, ${seed.updates.length} atualizações.`,
)
