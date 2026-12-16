import { openDatabase } from '../db/client'
import { loadEnv } from '../env'

const env = loadEnv()
await openDatabase(env.TICKETS_DB_URL, env.TICKETS_DB_AUTH_TOKEN, { migrateNow: true })
console.info('Migrações do banco de chamados aplicadas.')
