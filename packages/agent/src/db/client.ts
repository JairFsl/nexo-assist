import { mkdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@libsql/client'
import { drizzle } from 'drizzle-orm/libsql'
import { migrate } from 'drizzle-orm/libsql/migrator'
import * as schema from './schema'

export const MIGRATIONS_FOLDER = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  'drizzle',
)

export interface DatabaseOptions {
  authToken?: string | undefined
  migrationsFolder?: string
  migrateNow?: boolean
}

const isLocal = (url: string) => url.startsWith('file:')

/** Opens the conversations database; a local file is created and migrated, a remote one is migrated by the deploy (`db:migrate`). */
export async function openDatabase(
  url: string,
  {
    authToken,
    migrationsFolder = MIGRATIONS_FOLDER,
    migrateNow = isLocal(url),
  }: DatabaseOptions = {},
) {
  if (isLocal(url)) {
    await mkdir(dirname(url.slice('file:'.length)), { recursive: true })
  }
  const client = createClient(authToken ? { url, authToken } : { url })
  const db = drizzle(client, { schema })
  if (migrateNow) await migrate(db, { migrationsFolder })
  return db
}

export type Database = Awaited<ReturnType<typeof openDatabase>>
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0]
