import { describe, expect, it } from 'vitest'
import type { ConsoleItem } from './console'
import { byUrgency, itemStatus, matchesFilter } from './console-display'

const NOW = new Date('2026-12-15T15:00:00Z')

const item = (overrides: Partial<ConsoleItem> = {}): ConsoleItem => ({
  conversationId: 'c1',
  employeeId: 'ana.souza',
  state: 'agent',
  analystId: null,
  handoff: null,
  preview: null,
  updatedAt: NOW.toISOString(),
  online: false,
  typing: false,
  unread: 0,
  ticketIds: [],
  name: 'Ana Souza',
  department: 'Financeiro',
  tone: 'blue',
  ...overrides,
})

const waiting = (
  team: 'Suporte N1' | 'Suporte N2',
  respondBy: string,
  reason = 'pedido_do_funcionario',
) =>
  item({
    conversationId: `${team}-${respondBy}`,
    state: 'aguardando_atendente',
    handoff: {
      reason: reason as 'pedido_do_funcionario',
      team,
      summary: '',
      ticketIds: [],
      confidence: null,
      requestedAt: NOW.toISOString(),
      respondBy,
    },
  })

describe('console queues', () => {
  const n1 = waiting('Suporte N1', '2026-12-15T15:30:00Z')
  const n2 = waiting('Suporte N2', '2026-12-15T15:15:00Z', 'caso_critico')

  it('shows each analyst the queue of their team, with N2 also covering N1', () => {
    const juliana = { id: 'juliana.costa', team: 'Suporte N1' }
    const rafael = { id: 'rafael.lima', team: 'Suporte N2' }
    expect([n1, n2].filter((entry) => matchesFilter(entry, 'para_voce', juliana))).toEqual([n1])
    expect([n1, n2].filter((entry) => matchesFilter(entry, 'para_voce', rafael))).toEqual([n1, n2])
  })

  it('puts waiting conversations first, earliest deadline on top', () => {
    const idle = item({ conversationId: 'idle' })
    expect(byUrgency([idle, n1, n2]).map((entry) => entry.conversationId)).toEqual([
      n2.conversationId,
      n1.conversationId,
      'idle',
    ])
  })

  it('labels critical cases and far deadlines', () => {
    expect(itemStatus(n2, NOW).text).toBe('Caso crítico · contato em 15 min')
    const monday = waiting('Suporte N1', '2026-12-16T11:25:00Z')
    expect(itemStatus(monday, NOW).text).toBe('Transferida · contato até qua 16 dez, 08:25')
  })

  it('marks an idle conversation last answered by the agent as resolved', () => {
    const preview = { role: 'agent' as const, text: 'Pronto!', at: '2026-12-15T14:00:00Z' }
    expect(itemStatus(item({ preview }), NOW).text).toBe('Resolvida pelo agent')
    expect(itemStatus(item({ preview: { ...preview, at: NOW.toISOString() } }), NOW).text).toBe(
      'Agent atendendo',
    )
  })
})
