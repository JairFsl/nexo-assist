import { serve } from '@hono/node-server'
import { loadEnv } from './env'
import { createService } from './service'

const env = loadEnv()
const app = await createService(env)

const server = serve({ fetch: app.fetch, port: env.TICKETS_SERVICE_PORT }, ({ port }) => {
  console.info(`Serviço de chamados em http://localhost:${port}`)
})

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => server.close(() => process.exit(0)))
}
