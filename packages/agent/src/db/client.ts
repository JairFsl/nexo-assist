import { mkdir } from 'node:fs/promises'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@libsql/client'
import { drizzle } from 'drizzle-orm/libsql'
import { migrate } from 'drizzle-orm/libsql/migrator'
import * as schema from './schema'

const MIGRATIONS_FOLDER = fileURLToPath(new URL('../../drizzle', import.meta.url))

/** Opens the conversations database (local SQLite file or Turso) and applies pending migrations. */
export async function openDatabase(url: string, authToken?: string) {
  if (url.startsWith('file:')) {
    await mkdir(dirname(url.slice('file:'.length)), { recursive: true })
  }
  const client = createClient(authToken ? { url, authToken } : { url })
  const db = drizzle(client, { schema })
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER })
  return db
}

export type Database = Awaited<ReturnType<typeof openDatabase>>
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0]
