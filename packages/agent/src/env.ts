import { z } from 'zod'

const DEFAULT_MODEL = 'google/gemini-3.5-flash-lite'

const EnvSchema = z.object({
  NEXO_AGENT_MODEL: z
    .string()
    .trim()
    .transform((value) => value || DEFAULT_MODEL)
    .default(DEFAULT_MODEL),
  NEXO_AGENT_FALLBACK_MODEL: z
    .string()
    .trim()
    .transform((value) => value || null)
    .default(null),
})

export interface AgentEnv {
  model: string
  fallbackModel: string | null
}

/** Model choice from the environment; provider keys are read by Mastra's model router. */
export function loadAgentEnv(source: NodeJS.ProcessEnv = process.env): AgentEnv {
  const result = EnvSchema.safeParse(source)
  if (!result.success) {
    throw new Error(
      `Variáveis do agent inválidas (veja .env.example):\n${z.prettifyError(result.error)}`,
    )
  }
  return {
    model: result.data.NEXO_AGENT_MODEL,
    fallbackModel: result.data.NEXO_AGENT_FALLBACK_MODEL,
  }
}
