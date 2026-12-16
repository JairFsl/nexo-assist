import { z } from 'zod'

const rate = z.coerce.number().min(0).max(1).default(0)
const nonNegative = z.coerce.number().int().min(0).default(0)

const EnvSchema = z
  .object({
    TICKETS_SERVICE_PORT: z.coerce.number().int().positive().default(4000),
    TICKETS_SERVICE_TOKEN: z.string().min(16, 'use pelo menos 16 caracteres'),
    TICKETS_DB_URL: z.string().default('file:data/tickets.db'),
    TICKETS_DB_AUTH_TOKEN: z.string().optional(),
    TICKETS_FAILURE_RATE: rate,
    TICKETS_LOST_RESPONSE_RATE: rate,
    TICKETS_LATENCY_MS: nonNegative,
    TICKETS_OUTAGE_EVERY_S: nonNegative,
    TICKETS_OUTAGE_DURATION_S: nonNegative,
    VERCEL: z.string().optional(),
  })
  .refine(
    (env) =>
      env.TICKETS_OUTAGE_EVERY_S === 0 ||
      env.TICKETS_OUTAGE_DURATION_S < env.TICKETS_OUTAGE_EVERY_S,
    {
      error: 'TICKETS_OUTAGE_DURATION_S precisa ser menor que TICKETS_OUTAGE_EVERY_S',
      path: ['TICKETS_OUTAGE_DURATION_S'],
    },
  )
  .refine((env) => !(env.VERCEL === '1' && env.TICKETS_DB_URL.startsWith('file:')), {
    error: 'na Vercel o disco é só leitura: use um banco Turso (libsql://…)',
    path: ['TICKETS_DB_URL'],
  })
export type Env = z.infer<typeof EnvSchema>

/** Validates the service environment and fails fast with a readable message. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = EnvSchema.safeParse(source)
  if (!result.success) {
    throw new Error(
      `Variáveis de ambiente inválidas (veja .env.example):\n${z.prettifyError(result.error)}`,
    )
  }
  return result.data
}
