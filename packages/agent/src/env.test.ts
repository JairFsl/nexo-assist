import { describe, expect, it } from 'vitest'
import { loadAgentEnv } from './env'

describe('loadAgentEnv', () => {
  it('falls back to the default model when the variables are empty', () => {
    expect(loadAgentEnv({ NEXO_AGENT_MODEL: '', NEXO_AGENT_FALLBACK_MODEL: ' ' })).toEqual({
      model: 'google/gemini-3.5-flash-lite',
      fallbackModel: null,
    })
  })

  it('reads the configured models', () => {
    expect(
      loadAgentEnv({ NEXO_AGENT_MODEL: 'google/x', NEXO_AGENT_FALLBACK_MODEL: 'groq/y' }),
    ).toEqual({ model: 'google/x', fallbackModel: 'groq/y' })
  })
})
