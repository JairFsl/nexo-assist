import { describe, expect, it } from 'vitest'
import {
  agentCanAnswer,
  CONVERSATION_EVENTS,
  CONVERSATION_STATES,
  nextState,
  type ConversationEvent,
  type ConversationState,
} from './conversation'

const ALLOWED: Record<string, ConversationState> = {
  'agent:transferir': 'aguardando_atendente',
  'agent:encerrar': 'encerrada',
  'aguardando_atendente:assumir': 'com_analista',
  'aguardando_atendente:devolver': 'agent',
  'com_analista:devolver': 'agent',
  'com_analista:encerrar': 'encerrada',
}

describe('conversation state machine', () => {
  const cases = CONVERSATION_STATES.flatMap((state) =>
    CONVERSATION_EVENTS.map((event): [ConversationState, ConversationEvent] => [state, event]),
  )

  it.each(cases)('%s + %s', (state, event) => {
    expect(nextState(state, event)).toBe(ALLOWED[`${state}:${event}`] ?? null)
  })

  it('lets the LLM answer only while the conversation is with the agent', () => {
    expect(CONVERSATION_STATES.filter(agentCanAnswer)).toEqual(['agent'])
  })
})
