import { describe, expect, it } from 'vitest'
import { createNoteFilter, stripAnnotations, toModelMessages, withContext } from './history'
import type { AgentTurn } from './protocol'

describe('stripAnnotations', () => {
  it('removes history notes copied by the model and keeps the reply', () => {
    const reply =
      'Coloquei prioridade alta. Confira antes de eu criar:\n[Rascunho D-382, chamado novo "VPN", Rede e VPN, prioridade Alta; situação: pendente]'
    expect(stripAnnotations(reply)).toBe('Coloquei prioridade alta. Confira antes de eu criar:')
    expect(
      stripAnnotations('[Passos: consultou seus chamados: 3 abertos] Você tem 3 chamados.'),
    ).toBe('Você tem 3 chamados.')
  })

  it('keeps ordinary brackets', () => {
    expect(stripAnnotations('Use o atalho [Ctrl+Alt+Del].')).toBe('Use o atalho [Ctrl+Alt+Del].')
  })
})

describe('toModelMessages', () => {
  const turn = (id: string, label: string): [string, AgentTurn] => [
    id,
    {
      id,
      conversationId: 'c',
      trigger: 'mensagem',
      intent: 'conversa',
      understanding: '',
      action: 'responder',
      confidence: 1,
      rationale: '',
      rules: [],
      steps: [
        {
          tool: 't',
          label,
          status: 'ok',
          input: null,
          output: 'x'.repeat(400),
          rule: null,
          retries: 0,
          durationMs: 1,
        },
      ],
      usage: {
        model: 'm',
        inputTokens: 0,
        cachedInputTokens: 0,
        outputTokens: 0,
        costUsd: 0,
        latencyMs: 0,
      },
      status: 'ok',
      createdAt: new Date(),
    },
  ]
  const message = (id: number, role: 'funcionario' | 'agent', turnId: string | null = null) => ({
    id,
    conversationId: 'c',
    role,
    authorId: null,
    source: role === 'funcionario' ? ('texto' as const) : null,
    parts: [{ type: 'text' as const, text: `m${String(id)}` }],
    turnId,
    createdAt: new Date(),
  })

  it('keeps step notes only for the latest replies, shortened', () => {
    const turns = new Map([
      turn('a', 'passo a'),
      turn('b', 'passo b'),
      turn('c', 'passo c'),
      turn('d', 'passo d'),
    ])
    const history = toModelMessages(
      [
        message(1, 'funcionario'),
        message(2, 'agent', 'a'),
        message(3, 'funcionario'),
        message(4, 'agent', 'b'),
        message(5, 'funcionario'),
        message(6, 'agent', 'c'),
        message(7, 'funcionario'),
        message(8, 'agent', 'd'),
      ],
      new Map(),
      turns,
    )
    const notes = history.map((entry) => entry.content).join('\n')
    expect(notes).not.toContain('passo a')
    expect(notes).toContain('passo d')
    expect(notes).toMatch(/x{280,}…/)
    expect(notes).not.toMatch(/x{300}/)
  })
})

describe('createNoteFilter', () => {
  const run = (chunks: readonly string[]) => {
    const filter = createNoteFilter()
    return chunks.map((chunk) => filter.push(chunk)).join('') + filter.flush()
  }

  it('drops history notes split across deltas and keeps other brackets', () => {
    expect(run(['Pronto. [Ras', 'cunho D-381 pend', 'ente] Confira.'])).toBe('Pronto.  Confira.')
    expect(run(['Use [Ctrl', '+Alt] e [1]', ' depois.'])).toBe('Use [Ctrl+Alt] e [1] depois.')
    expect(run(['Veja [Car'])).toBe('Veja [Car')
  })
})

describe('withContext', () => {
  it('prefixes only the last employee message, keeping earlier ones unchanged', () => {
    const history = [
      { role: 'user' as const, content: 'oi' },
      { role: 'assistant' as const, content: 'Olá!' },
      { role: 'user' as const, content: 'minha VPN caiu' },
    ]
    const sent = withContext(history, 'Contexto do sistema: agora 10:00')
    expect(sent.slice(0, 2)).toEqual(history.slice(0, 2))
    expect(sent[2]?.content).toBe(
      'Contexto do sistema: agora 10:00\n\nMensagem do funcionário:\nminha VPN caiu',
    )
    expect(withContext([], 'ctx')).toEqual([{ role: 'user', content: 'ctx' }])
  })
})
