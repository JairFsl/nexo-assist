import type { Employee } from '@nexo/domain'
import { afterEach, describe, expect, it } from 'vitest'
import { AssistantError, claimsDraftChange, createAssistant } from './assistant'
import { MESSAGE_LIMIT } from './conversation'
import { createHarness, type Harness } from './evals/harness'
import { scriptedModel, understood, type ScriptedStep, type ToolCall } from './test/scripted-model'

let harness: Harness | undefined

afterEach(() => {
  harness?.close()
  harness = undefined
})

async function handoffOf(employee: Employee) {
  if (!harness) throw new Error('no harness')
  return (await harness.store.current(employee.id)).handoff
}

async function setup(script: Parameters<typeof scriptedModel>[0], chaos = {}) {
  const scripted = scriptedModel(script)
  harness = await createHarness(scripted.model, chaos)
  return { ...harness, scripted, ana: harness.employee('ana.souza') }
}

const VPN_DRAFT: ToolCall = [
  'montar_rascunho',
  {
    tipo: 'INC',
    titulo: 'VPN não conecta no notebook — erro 809',
    descricao: 'Desde ontem o notebook com Windows 11 não conecta na VPN e mostra o erro 809.',
    categoria: 'rede_vpn',
    subcategoria: 'VPN',
    afetados: 'individual',
    gravidade: 'parado',
    compromisso_hoje: true,
    chamados_diferentes: [],
  },
]

const draftOf = (result: Awaited<ReturnType<Harness['assistant']['sendMessage']>>) => {
  const part = result.messages.at(-1)?.parts.find((candidate) => candidate.type === 'draft')
  if (part?.type !== 'draft') throw new Error('no draft in reply')
  return part.draft
}

describe('agent turn', () => {
  it('records the decision protocol with steps, rules and usage', async () => {
    const { assistant, ana } = await setup([
      [understood('abrir_chamado'), VPN_DRAFT],
      'Coloquei prioridade alta por causa da reunião. Confira antes de eu criar:',
    ])
    const result = await assistant.sendMessage(ana, 'VPN com erro 809 e reunião às 14h')

    expect(result.turn).toMatchObject({
      intent: 'abrir_chamado',
      action: 'propor_rascunho',
      confidence: 0.9,
      usage: { model: 'gemini-3.5-flash-lite', inputTokens: 200, outputTokens: 40 },
    })
    expect(result.turn?.steps.map((step) => step.label)).toEqual([
      'conferiu duplicidade',
      'classificou a prioridade',
      'consultou o SLA',
      'montou o rascunho',
    ])
    expect(result.turn?.rules).toEqual(
      expect.arrayContaining(['duplicidade', 'prioridade', 'prazo', 'abertura']),
    )
    const draft = draftOf(result)
    expect(draft).toMatchObject({ label: 'D-381', status: 'pendente' })
    expect(draft.payload).toMatchObject({ kind: 'create', ticket: { priority: 'alta' } })
    expect(result.messages.at(-1)?.parts.map((part) => part.type)).toEqual(['text', 'draft'])
  })

  it('creates the ticket only on confirmation, once, without calling the model', async () => {
    const { assistant, ana, scripted, tickets } = await setup([
      [understood('abrir_chamado'), VPN_DRAFT],
      'Confira:',
    ])
    const before = await tickets.listTickets('ana.souza')
    const draft = draftOf(await assistant.sendMessage(ana, 'VPN com erro 809'))
    expect(await tickets.listTickets('ana.souza')).toHaveLength(before.length)

    const confirmed = await assistant.confirmDraft(ana, draft.id)
    expect(confirmed.turn).toMatchObject({ action: 'criar_chamado', usage: { model: null } })
    await expect(assistant.confirmDraft(ana, draft.id)).rejects.toThrow(AssistantError)
    expect(await tickets.listTickets('ana.souza')).toHaveLength(before.length + 1)
    expect(scripted.calls()).toBe(2)
  })

  it('keeps the draft pending when the ticket system is down', async () => {
    const { assistant, ana } = await setup([[understood('abrir_chamado'), VPN_DRAFT], 'Confira:'], {
      failureRate: 1,
    })
    const sent = await assistant.sendMessage(ana, 'VPN com erro 809')
    expect(sent.turn?.steps[0]).toMatchObject({
      label: 'conferiu duplicidade',
      status: 'erro',
      retries: 4,
    })
    const draft = draftOf(sent)

    const failed = await assistant.confirmDraft(ana, draft.id)
    expect(failed.turn).toMatchObject({ status: 'erro' })
    expect(failed.messages.at(-1)?.parts[0]).toMatchObject({ type: 'notice', tone: 'error' })
    const view = await assistant.view(ana)
    const stored = view.messages
      .flatMap((message) => message.parts)
      .find((part) => part.type === 'draft')
    expect(stored).toMatchObject({ draft: { status: 'pendente' } })
  })

  it('transfers to an analyst and silences the agent', async () => {
    const { assistant, ana, scripted } = await setup([
      [
        understood('falar_com_analista'),
        [
          'transferir_para_analista',
          {
            motivo: 'pedido_do_funcionario',
            resumo: 'Ana pediu para falar com um analista sobre a VPN.',
            chamados: [],
          },
        ],
      ],
      'Chamei um analista.',
    ])
    const result = await assistant.sendMessage(ana, 'Quero falar com uma pessoa')
    expect(result.turn?.action).toBe('transferir')

    const view = await assistant.view(ana)
    expect(view.state).toBe('aguardando_atendente')
    expect(view.handoff).toEqual({ team: 'Suporte N1', respondBy: expect.any(String) as string })
    expect(await handoffOf(ana)).toMatchObject({ reason: 'pedido_do_funcionario' })

    const later = await assistant.sendMessage(ana, 'Alguém aí?')
    expect(later.turn).toBeNull()
    expect(scripted.calls()).toBe(2)
    expect((await assistant.view(ana)).messageCount).toBe(1)
  })

  it('never shows a ticket of another employee', async () => {
    const { assistant, ana } = await setup([
      [understood('consultar_chamado'), ['consultar_chamado', { numero: 'INC-20150' }]],
      'Não encontrei esse chamado entre os seus.',
    ])
    const result = await assistant.sendMessage(ana, 'Status do INC-20150?')
    expect(result.turn?.steps[0]).toMatchObject({ status: 'nao_encontrado', rule: 'privacidade' })
    expect(result.messages.at(-1)?.parts.some((part) => part.type === 'ticket')).toBe(false)
  })

  it('offers an analyst on an overdue ticket and transfers on click without the model', async () => {
    const { assistant, ana, scripted } = await setup([
      [understood('consultar_chamado'), ['consultar_chamado', { numero: 'INC-20311' }]],
      'Está sem atualização há 5 dias. Quer que eu chame um analista?',
    ])
    const result = await assistant.sendMessage(ana, 'Como está o INC-20311?')
    const reply = result.messages.at(-1)
    expect(reply?.parts.map((part) => part.type)).toEqual(['ticket', 'text', 'options'])
    const options = reply?.parts.find((part) => part.type === 'options')
    if (!reply || options?.type !== 'options') throw new Error('no options')

    const transfer = await assistant.chooseOption(ana, reply.id, 'analista')
    expect(transfer.turn).toMatchObject({ action: 'transferir', usage: { model: null } })
    expect(await handoffOf(ana)).toMatchObject({
      reason: 'chamado_vencido',
      team: 'Suporte N2',
      ticketIds: ['INC-20311'],
    })
    await expect(assistant.chooseOption(ana, reply.id, 'analista')).rejects.toThrow(AssistantError)
    expect(scripted.calls()).toBe(2)
  })

  it('asks first when unsure and calls an analyst if still unsure', async () => {
    const { assistant, ana } = await setup([
      [understood('conversa', 'baixa')],
      'O que exatamente não está funcionando?',
      [understood('conversa', 'baixa')],
      'Não entendi.',
    ])
    const first = await assistant.sendMessage(ana, 'Não está funcionando')
    expect(first.turn?.action).toBe('perguntar')
    expect((await assistant.view(ana)).state).toBe('agent')

    const second = await assistant.sendMessage(ana, 'aquilo lá')
    expect(second.turn?.action).toBe('transferir')
    expect(second.turn?.rules).toContain('confianca')
    expect((await handoffOf(ana))?.reason).toBe('baixa_confianca')
  })

  it('refunds the message when the model fails', async () => {
    const { assistant, ana } = await setup([new Error('quota')])
    const result = await assistant.sendMessage(ana, 'Oi')
    expect(result.turn?.status).toBe('erro')
    expect(result.messages.at(-1)?.parts[0]).toMatchObject({ type: 'notice', tone: 'error' })
    expect((await assistant.view(ana)).messageCount).toBe(0)
  })
})

describe('message limit', () => {
  it('stops at 30 typed messages per conversation; a new conversation starts over', async () => {
    const script = Array.from({ length: MESSAGE_LIMIT }, (): ScriptedStep[] => [
      [understood('conversa')],
      'Ok.',
    ]).flat()
    const { assistant, ana, store } = await setup([...script])
    await expect(assistant.startNewConversation(ana)).rejects.toThrow(AssistantError)

    for (let index = 0; index < MESSAGE_LIMIT; index++)
      await assistant.sendMessage(ana, `mensagem ${String(index)}`)
    const full = await assistant.view(ana)
    expect(full).toMatchObject({ messageCount: MESSAGE_LIMIT, limitReached: true })
    await expect(assistant.sendMessage(ana, 'mais uma')).rejects.toMatchObject({
      code: 'limite_atingido',
    })

    expect((await assistant.view(ana)).id).toBe(full.id)
    const fresh = await assistant.startNewConversation(ana)
    expect(fresh).toMatchObject({ messageCount: 0, limitReached: false, state: 'agent' })
    expect(fresh.id).not.toBe(full.id)
    expect((await store.get(full.id))?.state).toBe('encerrada')
  })

  it('does not count option clicks', async () => {
    const { assistant, ana } = await setup([
      [
        understood('abrir_chamado'),
        [
          'perguntar_com_opcoes',
          { pergunta: 'Quem está sendo afetado?', opcoes: ['Só eu', 'Minha equipe'] },
        ],
      ],
      'Não há chamado aberto sobre VPN.',
      [understood('abrir_chamado')],
      'Tem algum compromisso hoje?',
    ])
    const asked = await assistant.sendMessage(ana, 'VPN com erro 809')
    const reply = asked.messages.at(-1)
    if (!reply) throw new Error('no reply')
    await assistant.chooseOption(ana, reply.id, 'opcao-1')
    expect((await assistant.view(ana)).messageCount).toBe(1)
  })

  it('rejects empty and oversized messages', async () => {
    const { assistant, ana } = await setup([])
    await expect(assistant.sendMessage(ana, '   ')).rejects.toMatchObject({
      code: 'mensagem_invalida',
    })
    await expect(assistant.sendMessage(ana, 'x'.repeat(2001))).rejects.toMatchObject({
      code: 'mensagem_invalida',
    })
  })
})

describe('model failure after a tool acted', () => {
  it('keeps the draft and does not refund an option click', async () => {
    const { assistant, ana } = await setup([
      [
        understood('abrir_chamado'),
        [
          'perguntar_com_opcoes',
          { pergunta: 'Quem está sendo afetado?', opcoes: ['Só eu', 'Minha equipe'] },
        ],
      ],
      'Quem está sendo afetado?',
      [understood('abrir_chamado'), VPN_DRAFT],
      new Error('timeout'),
    ])
    const asked = await assistant.sendMessage(ana, 'VPN com erro 809')
    const reply = asked.messages.at(-1)
    if (!reply) throw new Error('no reply')
    const result = await assistant.chooseOption(ana, reply.id, 'opcao-1')

    expect(result.turn).toMatchObject({ status: 'erro', action: 'propor_rascunho' })
    expect(draftOf(result).status).toBe('pendente')
    expect((await assistant.view(ana)).messageCount).toBe(1)
  })
})

describe('concurrency and guardrail regressions', () => {
  it('opens a single conversation for simultaneous first visits', async () => {
    const { assistant, ana } = await setup([])
    const views = await Promise.all([1, 2, 3, 4].map(() => assistant.view(ana)))
    expect(new Set(views.map((view) => view.id)).size).toBe(1)
  })

  it('does not call the model when the conversation was transferred before the lock', async () => {
    const { assistant, ana, store, scripted } = await setup([[understood('conversa')], 'Oi'])
    const conversation = await store.current(ana.id)
    const original = store.acquireTurn.bind(store)
    store.acquireTurn = async (employeeId) => {
      await store.transition(conversation.id, 'agent', 'transferir', 'agent')
      return original(employeeId)
    }
    const result = await assistant.sendMessage(ana, 'Oi')
    expect(result.turn).toBeNull()
    expect(scripted.calls()).toBe(0)
    expect((await store.get(conversation.id))?.messageCount).toBe(0)
  })

  it('starts exactly one new conversation when asked twice at the limit', async () => {
    const script = Array.from({ length: MESSAGE_LIMIT }, (): ScriptedStep[] => [
      [understood('conversa')],
      'Ok.',
    ]).flat()
    const { assistant, ana } = await setup(script)
    for (let index = 0; index < MESSAGE_LIMIT; index++) {
      await assistant.sendMessage(ana, `mensagem ${String(index)}`)
    }
    const results = await Promise.allSettled([
      assistant.startNewConversation(ana),
      assistant.startNewConversation(ana),
    ])
    const opened = results.flatMap((result) =>
      result.status === 'fulfilled' ? [result.value.id] : [],
    )
    expect(new Set(opened).size).toBe(1)
  })

  it('blocks option replies that would call the model after the limit', async () => {
    const script = Array.from({ length: MESSAGE_LIMIT }, (): ScriptedStep[] => [
      [
        understood('conversa'),
        ['perguntar_com_opcoes', { pergunta: 'Algo mais?', opcoes: ['Sim', 'Não'] }],
      ],
      'Ok.',
    ]).flat()
    const { assistant, ana } = await setup(script)
    let last: Awaited<ReturnType<Harness['assistant']['sendMessage']>> | undefined
    for (let index = 0; index < MESSAGE_LIMIT; index++) {
      last = await assistant.sendMessage(ana, `mensagem ${String(index)}`)
    }
    const reply = last?.messages.at(-1)
    if (!reply) throw new Error('no reply')
    await expect(assistant.chooseOption(ana, reply.id, 'opcao-1')).rejects.toMatchObject({
      code: 'limite_atingido',
    })
  })

  it('discards a draft made in a turn understood as out of scope', async () => {
    const { assistant, ana } = await setup([
      [VPN_DRAFT, understood('fora_de_escopo')],
      'Isso é com o RH.',
    ])
    const result = await assistant.sendMessage(ana, 'Quero marcar férias')
    expect(result.turn).toMatchObject({ action: 'redirecionar' })
    expect(result.turn?.rules).toContain('escopo')
    expect(result.messages.at(-1)?.parts.some((part) => part.type === 'draft')).toBe(false)
  })

  it('keeps only the employee own tickets in the handoff', async () => {
    const { assistant, ana } = await setup([
      [
        understood('falar_com_analista'),
        [
          'transferir_para_analista',
          {
            motivo: 'pedido_do_funcionario',
            resumo: 'Ana quer falar sobre dois chamados com um analista.',
            chamados: ['INC-20150', 'INC-20311'],
          },
        ],
      ],
      'Chamei um analista.',
    ])
    await assistant.sendMessage(ana, 'Quero falar com alguém')
    expect((await handoffOf(ana))?.ticketIds).toEqual(['INC-20311'])
  })

  it('adds a clear notice when the ticket system fails during a turn', async () => {
    const { assistant, ana } = await setup(
      [
        [
          understood('consultar_chamado'),
          ['listar_meus_chamados', { situacao: 'abertos', mostrar_para_escolha: true }],
        ],
        'Não consegui.',
      ],
      { failureRate: 1 },
    )
    const result = await assistant.sendMessage(ana, 'Meus chamados?')
    const parts = result.messages.at(-1)?.parts ?? []
    expect(parts.at(-2)).toMatchObject({ type: 'notice', tone: 'error' })
    expect(parts.at(-1)).toMatchObject({
      type: 'options',
      options: [
        { label: 'Tentar de novo', action: 'reply', message: 'Meus chamados?' },
        { label: 'Falar com um analista', action: 'transfer' },
      ],
    })
  })

  it('does not repeat a question already asked in the reply text', async () => {
    const { assistant, ana } = await setup([
      [
        understood('abrir_chamado'),
        [
          'perguntar_com_opcoes',
          { pergunta: 'Quem está sendo afetado?', opcoes: ['Só eu', 'Minha equipe'] },
        ],
      ],
      'Entendido. Quem está sendo afetado?',
    ])
    const reply = (await assistant.sendMessage(ana, 'Meu notebook não liga')).messages.at(-1)
    expect(reply?.parts).toContainEqual(
      expect.objectContaining({ type: 'options', question: null }),
    )
  })

  it('labels a question as asking even after consulting tickets', async () => {
    const { assistant, ana } = await setup([
      [
        understood('abrir_chamado'),
        ['listar_meus_chamados', { situacao: 'abertos', mostrar_para_escolha: false }],
      ],
      'Não há chamado sobre VPN. Quem está sendo afetado?',
    ])
    const result = await assistant.sendMessage(ana, 'VPN com erro 809')
    expect(result.turn?.action).toBe('perguntar')
  })
})

describe('draft editing', () => {
  it('lets the employee edit a pending draft before confirming', async () => {
    const { assistant, ana, tickets } = await setup([
      [understood('abrir_chamado'), VPN_DRAFT],
      'Confira:',
    ])
    const draft = draftOf(await assistant.sendMessage(ana, 'VPN com erro 809'))
    const edited = await assistant.editDraft(ana, draft.id, {
      title: 'VPN cai com erro 809 no notebook',
      text: 'Desde ontem o notebook não conecta na VPN; o erro 809 aparece ao conectar.',
    })
    expect(edited.payload).toMatchObject({
      kind: 'create',
      ticket: { title: 'VPN cai com erro 809 no notebook', priority: 'alta' },
    })

    await assistant.confirmDraft(ana, draft.id)
    const created = await tickets.listTickets('ana.souza')
    expect(created.some((ticket) => ticket.title === 'VPN cai com erro 809 no notebook')).toBe(true)
    await expect(
      assistant.editDraft(ana, draft.id, { title: 'Outro título' }),
    ).rejects.toMatchObject({
      code: 'acao_invalida',
    })
  })
})

describe('analyst on request', () => {
  it('transfers without the model and without counting, even at the limit', async () => {
    const { assistant, ana, scripted } = await setup([])
    const result = await assistant.requestAnalyst(ana)
    expect(result.turn).toMatchObject({ action: 'transferir', usage: { model: null } })
    expect(await assistant.summary(ana)).toMatchObject({
      state: 'aguardando_atendente',
      messageCount: 0,
      handoff: { team: 'Suporte N1' },
    })
    expect(await handoffOf(ana)).toMatchObject({ reason: 'pedido_do_funcionario' })
    expect(scripted.calls()).toBe(0)
  })
})

describe('usage limits', () => {
  it('slows down an employee who types too fast and caps model turns per day', async () => {
    const script = Array.from({ length: 4 }, (): ScriptedStep[] => [
      [understood('conversa')],
      'Ok.',
    ]).flat()
    const scripted = scriptedModel(script)
    harness = await createHarness(scripted.model, {}, { modelTurnsPerDay: 3, messagesPerMinute: 2 })
    const ana = harness.employee('ana.souza')
    const carla = harness.employee('carla.mendes')

    await harness.assistant.sendMessage(ana, 'um')
    await harness.assistant.sendMessage(ana, 'dois')
    await expect(harness.assistant.sendMessage(ana, 'três')).rejects.toMatchObject({
      code: 'devagar',
    })

    await harness.assistant.sendMessage(carla, 'oi')
    await expect(harness.assistant.sendMessage(carla, 'de novo')).rejects.toMatchObject({
      code: 'limite_diario',
    })
    expect(scripted.calls()).toBe(6)
  })

  it('refuses model turns with a clear code when the model key is missing', async () => {
    const scripted = scriptedModel([])
    harness = await createHarness(scripted.model)
    const assistant = createAssistant({
      store: harness.store,
      tickets: harness.tickets,
      agent: harness.agent,
      modelKeyMissing: true,
    })
    const ana = harness.employee('ana.souza')
    await expect(assistant.sendMessage(ana, 'oi')).rejects.toMatchObject({
      code: 'modelo_nao_configurado',
    })
    await assistant.requestAnalyst(ana)
    expect(scripted.calls()).toBe(0)
  })

  it('limits a visitor across shared accounts by client key', async () => {
    const scripted = scriptedModel(
      Array.from({ length: 3 }, (): ScriptedStep[] => [[understood('conversa')], 'Ok.']).flat(),
    )
    harness = await createHarness(scripted.model, {}, { clientTurnsPerHour: 2 })
    const ana = harness.employee('ana.souza')
    const carla = harness.employee('carla.mendes')
    await harness.assistant.sendMessage(ana, 'um', { client: 'visitante' })
    await harness.assistant.sendMessage(carla, 'dois', { client: 'visitante' })
    await expect(
      harness.assistant.sendMessage(carla, 'três', { client: 'visitante' }),
    ).rejects.toMatchObject({ code: 'devagar' })
    await harness.assistant.sendMessage(carla, 'quatro', { client: 'outro' })
  })

  it('counts failed turns, offers an analyst on failure and paces messages to the analyst', async () => {
    harness = await createHarness(
      scriptedModel([new Error('quota')]).model,
      {},
      { modelTurnsPerDay: 1, messagesPerMinute: 1 },
    )
    const ana = harness.employee('ana.souza')
    const failed = await harness.assistant.sendMessage(ana, 'oi')
    const reply = failed.messages.at(-1)
    expect(reply?.parts.map((part) => part.type)).toEqual(['notice', 'options'])
    await expect(harness.assistant.sendMessage(ana, 'de novo')).rejects.toMatchObject({
      code: 'devagar',
    })

    if (!reply) throw new Error('no reply')
    await harness.assistant.chooseOption(ana, reply.id, 'analista')
    await harness.assistant.sendMessage(ana, 'um')
    await expect(harness.assistant.sendMessage(ana, 'dois')).rejects.toMatchObject({
      code: 'devagar',
    })
  })
})

describe('claims about drafts', () => {
  it('flags a reply that says the draft changed when no tool changed it', async () => {
    const { assistant, ana } = await setup([
      [understood('abrir_chamado'), VPN_DRAFT],
      'Confira:',
      [understood('abrir_chamado')],
      'Pronto, atualizei o rascunho com essa informação.',
    ])
    await assistant.sendMessage(ana, 'VPN com erro 809')
    const result = await assistant.sendMessage(ana, 'Começou depois da atualização do Windows')
    expect(result.messages.at(-1)?.parts.at(-1)).toMatchObject({ type: 'notice', tone: 'info' })
  })

  it.each([
    ['Atualizei o rascunho com a reunião das 14h.', true],
    ['O rascunho foi atualizado.', true],
    ['Preparei o rascunho para você conferir.', false],
    ['Confira o rascunho abaixo.', false],
  ])('%s → %s', (text, claims) => {
    expect(claimsDraftChange(text)).toBe(claims)
  })
})

describe('case summary', () => {
  it('leads with the overdue ticket and the current request', async () => {
    const { assistant, ana } = await setup([
      [understood('consultar_chamado'), ['consultar_chamado', { numero: 'INC-20311' }]],
      'Está vencido. Quer que eu chame um analista?',
    ])
    const reply = (await assistant.sendMessage(ana, 'Como está o INC-20311?')).messages.at(-1)
    if (!reply) throw new Error('no reply')
    await assistant.chooseOption(ana, reply.id, 'analista')
    const handoff = await handoffOf(ana)
    expect(handoff?.summary).toMatch(
      /Chamados envolvidos: INC-20311 — Notebook lento.*prazo vencido/,
    )
    expect(handoff?.summary).toContain('Pedido atual: entendeu consultar_chamado')
    expect(handoff?.summary).toContain('"Como está o INC-20311?"')
  })
})
