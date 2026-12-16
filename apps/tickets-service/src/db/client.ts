import { mkdir } from 'node:fs/promises'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@libsql/client'
import { drizzle } from 'drizzle-orm/libsql'
import { migrate } from 'drizzle-orm/libsql/migrator'
import * as schema from './schema'

const MIGRATIONS_FOLDER = fileURLToPath(new URL('../../drizzle', import.meta.url))

export const isLocalDatabase = (url: string) => url.startsWith('file:')

/** Opens the tickets database; a local file is created and migrated, a remote one is migrated by the deploy (`db:migrate`). */
export async function openDatabase(
  url: string,
  authToken?: string,
  { migrateNow = isLocalDatabase(url) } = {},
) {
  if (isLocalDatabase(url)) {
    await mkdir(dirname(url.slice('file:'.length)), { recursive: true })
  }
  const client = createClient(authToken ? { url, authToken } : { url })
  const db = drizzle(client, { schema })
  if (migrateNow) await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER })
  return db
}

export type Database = Awaited<ReturnType<typeof openDatabase>>
