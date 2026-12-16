import { Hono } from 'hono'
import { loadEnv } from './env'
import { createService } from './service'

let service: ReturnType<typeof createService> | undefined

const app = new Hono()

app.all('*', async (c) => {
  service ??= createService(loadEnv()).catch((error: unknown) => {
    service = undefined
    throw error
  })
  return (await service).fetch(c.req.raw)
})

/** Serverless entry (Vercel): the service opens its database on the first request, without top-level await. */
export default app
