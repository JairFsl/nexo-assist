import { openDatabase } from '../db/client'

const url = process.env.APP_DB_URL?.trim()
const authToken = process.env.APP_DB_AUTH_TOKEN?.trim()
if (!url) {
  throw new Error('Defina APP_DB_URL (e APP_DB_AUTH_TOKEN, no Turso) para aplicar as migrações.')
}
await openDatabase(url, { authToken: authToken === '' ? undefined : authToken, migrateNow: true })
console.info('Migrações do banco de conversas aplicadas.')
