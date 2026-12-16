import { seedAnalysts } from '@nexo/domain/seed'
import { afterEach, describe, expect, it } from 'vitest'
import { createAnalystConsole } from './console'
import { createHarness, NOW, type Harness } from './evals/harness'
import { scriptedModel } from './test/scripted-model'

let harness: Harness | undefined

afterEach(() => {
  harness?.close()
  harness = undefined
})

const [rafael, juliana] = seedAnalysts()
if (!rafael || !juliana) throw new Error('seed analysts missing')

async function transferredConversation() {
  harness = await createHarness(scriptedModel([]).model)
  const ana = harness.employee('ana.souza')
  await harness.assistant.requestAnalyst(ana)
  const desk = createAnalystConsole({
    store: harness.store,
    tickets: harness.tickets,
    now: () => NOW,
  })
  const [item] = await desk.inbox()
  if (!item) throw new Error('no conversation')
  return { harness, ana, desk, id: item.conversationId }
}

describe('analyst console', () => {
  it('lists the conversation waiting for an analyst with its handoff', async () => {
    const { desk } = await transferredConversation()
    const [item] = await desk.inbox()
    expect(item).toMatchObject({
      employeeId: 'ana.souza',
      state: 'aguardando_atendente',
      handoff: { reason: 'pedido_do_funcionario', team: 'Suporte N1' },
    })
    expect(item?.preview?.text).toContain('Transferida para o Suporte N1')
  })

  it('assumes, replies, gives back to the agent and records each step', async () => {
    const { harness: h, ana, desk, id } = await transferredConversation()
    await expect(desk.reply(rafael, id, 'Oi')).rejects.toMatchObject({ code: 'acao_invalida' })

    await desk.assume(rafael, id)
    await expect(desk.reply(juliana, id, 'Oi')).rejects.toMatchObject({
      code: 'conversa_de_outro_analista',
    })
    await desk.reply(rafael, id, 'Olá, Ana! Vou verificar o seu caso.')
    const opened = await desk.open(id)
    expect(opened.item).toMatchObject({ state: 'com_analista', analystId: 'rafael.lima' })
    expect(opened.tickets?.length).toBeGreaterThan(0)
    expect(opened.messages.at(-1)).toMatchObject({ role: 'analista', authorId: 'rafael.lima' })

    await desk.giveBack(rafael, id)
    expect(await h.assistant.summary(ana)).toMatchObject({ state: 'agent' })
    const texts = (await desk.open(id)).messages.flatMap((message) =>
      message.parts.flatMap((part) => (part.type === 'notice' ? [part.text] : [])),
    )
    expect(texts).toEqual(
      expect.arrayContaining([
        'Rafael Lima assumiu · agent pausado',
        'Rafael Lima devolveu a conversa ao agent',
      ]),
    )
  })

  it('closes only an assumed conversation; the employee can then start a new one', async () => {
    const { harness: h, ana, desk, id } = await transferredConversation()
    await expect(desk.close(rafael, id)).rejects.toMatchObject({ code: 'acao_invalida' })
    await desk.assume(rafael, id)
    await desk.close(rafael, id)
    expect(await h.assistant.summary(ana)).toMatchObject({ state: 'encerrada' })
    const fresh = await h.assistant.startNewConversation(ana)
    expect(fresh).toMatchObject({ state: 'agent', messageCount: 0 })
  })
})

describe('inbox signals', () => {
  it('reports presence, typing and unanswered employee messages', async () => {
    const { harness: h, ana, desk, id } = await transferredConversation()
    await h.assistant.sendMessage(ana, 'Alguém pode me ajudar?')
    await h.assistant.sendMessage(ana, 'É urgente.')
    await h.assistant.typing(ana)

    const [item] = await desk.inbox()
    expect(item).toMatchObject({ conversationId: id, online: true, typing: true, unread: 2 })

    await desk.assume(rafael, id)
    await desk.reply(rafael, id, 'Estou aqui, Ana.')
    expect((await desk.open(id)).item.unread).toBe(0)
  })
})

describe('ownership', () => {
  it('ignores a late close from an analyst who no longer owns the conversation', async () => {
    const { harness: h, desk, id } = await transferredConversation()
    await desk.assume(rafael, id)
    const moved = await h.store.transition(
      id,
      'com_analista',
      'encerrar',
      'analista',
      {},
      'juliana.costa',
    )
    expect(moved).toBeNull()
    expect(await h.store.claimForAnalyst(id, 'juliana.costa')).toBe(false)
    expect(await h.store.claimForAnalyst(id, rafael.id)).toBe(true)
  })
})
