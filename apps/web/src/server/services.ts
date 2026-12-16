import 'server-only'
import { resolve } from 'node:path'
import {
  createAnalystConsole,
  createAssistant,
  createConversationStore,
  createNexoAgent,
  loadAgentEnv,
  openDatabase,
  type AnalystConsole,
  type Assistant,
} from '@nexo/agent'
import { createTicketsClient } from '@nexo/tickets-client'
import { z } from 'zod'

const EnvSchema = z
  .object({
    APP_DB_URL: z.string().trim().default('file:data/app.db'),
    APP_DB_AUTH_TOKEN: z
      .string()
      .trim()
      .transform((value) => value || undefined)
      .optional(),
    TICKETS_SERVICE_URL: z.url().default('http://localhost:4000'),
    TICKETS_SERVICE_TOKEN: z.string().min(16, 'use pelo menos 16 caracteres'),
    NEXO_DAILY_MODEL_TURNS: z.coerce.number().int().positive().default(150),
    NEXO_MESSAGES_PER_MINUTE: z.coerce.number().int().positive().default(8),
    NEXO_CLIENT_TURNS_PER_HOUR: z.coerce.number().int().positive().default(40),
  })
  .superRefine((env, context) => {
    if (process.env.VERCEL !== '1') return
    if (env.APP_DB_URL.startsWith('file:')) {
      context.addIssue({
        code: 'custom',
        path: ['APP_DB_URL'],
        message: 'na Vercel o disco é só leitura: use um banco Turso (libsql://…)',
      })
    }
    if (/localhost|127\.0\.0\.1/.test(env.TICKETS_SERVICE_URL)) {
      context.addIssue({
        code: 'custom',
        path: ['TICKETS_SERVICE_URL'],
        message: 'aponte para o serviço de chamados publicado',
      })
    }
  })

const MIGRATIONS_FOLDER = resolve(process.cwd(), '../../packages/agent/drizzle')

interface Services {
  assistant: Assistant
  desk: AnalystConsole
}

async function build(): Promise<Services> {
  const env = EnvSchema.safeParse(process.env)
  if (!env.success) {
    throw new Error(
      `Variáveis de ambiente inválidas (veja .env.example):\n${z.prettifyError(env.error)}`,
    )
  }
  const { model, fallbackModel, missingKey } = loadAgentEnv()
  if (missingKey) {
    console.warn(
      `[nexo] ${missingKey} não está definida no .env: o chat funciona, mas o agent não responde até a chave ser configurada.`,
    )
  }
  const db = await openDatabase(env.data.APP_DB_URL, {
    authToken: env.data.APP_DB_AUTH_TOKEN,
    migrationsFolder: MIGRATIONS_FOLDER,
  })
  const store = createConversationStore(db)
  const tickets = createTicketsClient({
    baseUrl: env.data.TICKETS_SERVICE_URL,
    token: env.data.TICKETS_SERVICE_TOKEN,
  })
  return {
    assistant: createAssistant({
      store,
      tickets,
      agent: createNexoAgent({ primary: model, fallback: fallbackModel }),
      modelKeyMissing: missingKey !== null,
      limits: {
        modelTurnsPerDay: env.data.NEXO_DAILY_MODEL_TURNS,
        messagesPerMinute: env.data.NEXO_MESSAGES_PER_MINUTE,
        clientTurnsPerHour: env.data.NEXO_CLIENT_TURNS_PER_HOUR,
      },
    }),
    desk: createAnalystConsole({ store, tickets }),
  }
}

let instance: Promise<Services> | undefined

function services(): Promise<Services> {
  instance ??= build().catch((error: unknown) => {
    instance = undefined
    throw error
  })
  return instance
}

/** The employee-side assistant (conversations database, ticket service client and agent), built on first use. */
export async function getAssistant(): Promise<Assistant> {
  return (await services()).assistant
}

/** The analyst console over the same conversations database. */
export async function getConsole(): Promise<AnalystConsole> {
  return (await services()).desk
}
