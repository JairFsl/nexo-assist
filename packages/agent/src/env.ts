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
  /** Environment variable with the primary model's key when it is missing, e.g. GOOGLE_GENERATIVE_AI_API_KEY. */
  missingKey: string | null
}

const PROVIDER_KEYS: Readonly<Record<string, string>> = {
  google: 'GOOGLE_GENERATIVE_AI_API_KEY',
  groq: 'GROQ_API_KEY',
  openai: 'OPENAI_API_KEY',
  anthropic: 'ANTHROPIC_API_KEY',
}

function missingKeyFor(model: string, source: NodeJS.ProcessEnv): string | null {
  const key = PROVIDER_KEYS[model.split('/')[0] ?? '']
  return key && !source[key]?.trim() ? key : null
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
    missingKey: missingKeyFor(result.data.NEXO_AGENT_MODEL, source),
  }
}
