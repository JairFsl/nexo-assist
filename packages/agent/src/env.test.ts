import { describe, expect, it } from 'vitest'
import { loadAgentEnv } from './env'

describe('loadAgentEnv', () => {
  it('falls back to the default model when the variables are empty', () => {
    expect(loadAgentEnv({ NEXO_AGENT_MODEL: '', NEXO_AGENT_FALLBACK_MODEL: ' ' })).toMatchObject({
      model: 'google/gemini-3.5-flash-lite',
      fallbackModel: null,
    })
  })

  it('reads the configured models', () => {
    expect(
      loadAgentEnv({ NEXO_AGENT_MODEL: 'google/x', NEXO_AGENT_FALLBACK_MODEL: 'groq/y' }),
    ).toMatchObject({ model: 'google/x', fallbackModel: 'groq/y' })
  })

  it('names the missing key of the primary model provider', () => {
    expect(loadAgentEnv({}).missingKey).toBe('GOOGLE_GENERATIVE_AI_API_KEY')
    expect(loadAgentEnv({ GOOGLE_GENERATIVE_AI_API_KEY: 'k' }).missingKey).toBeNull()
    expect(loadAgentEnv({ NEXO_AGENT_MODEL: 'groq/llama-3.3-70b-versatile' }).missingKey).toBe(
      'GROQ_API_KEY',
    )
  })
})
