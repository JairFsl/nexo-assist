import { randomUUID } from 'node:crypto'
import { RequestContext } from '@mastra/core/request-context'
import {
  formatDateTime,
  PRIORITY_LABELS,
  ticketSla,
  type Employee,
  type Ticket,
} from '@nexo/domain'
import {
  TicketConflictError,
  TicketNotFoundError,
  TicketRequestError,
  type TicketsClient,
} from '@nexo/tickets-client'
import type { NexoAgent } from './agent'
import {
  agentCanAnswer,
  HANDOFF_REASON_LABELS,
  MESSAGE_LIMIT,
  type ConversationState,
  type HandoffReason,
} from './conversation'
import type { Handoff, MessageSource } from './db/schema'
import { handOff, type HandoffContext, type HandoffRequest } from './handoff'
import { contextBlock, stripAnnotations, toModelMessages } from './history'
import {
  overdueOffer,
  partsOfType,
  toTicketCard,
  type Draft,
  type DraftKind,
  type MessagePart,
} from './parts'
import { estimateCostUsd } from './pricing'
import type { Action, AgentTurn, Intent, TurnTrigger } from './protocol'
import type { Conversation, ConversationStore, StoredMessage, TurnLock } from './store'
import { CONFIDENCE_THRESHOLD } from './tools'
import {
  LEGACY_UNAVAILABLE,
  TurnRecorder,
  turnTicketReads,
  type TurnEvent,
  type TurnRequestContext,
} from './turn'

export const MAX_MESSAGE_LENGTH = 2000
const HISTORY_LIMIT = 14
const MAX_STEPS = 5
const STEP_TIMEOUT_MS = 20_000
const TURN_TIMEOUT_MS = 45_000

export const ASSISTANT_ERROR_CODES = [
  'mensagem_invalida',
  'limite_atingido',
  'conversa_encerrada',
  'conversa_com_analista',
  'ocupado',
  'acao_invalida',
  'nova_conversa_indisponivel',
] as const
export type AssistantErrorCode = (typeof ASSISTANT_ERROR_CODES)[number]

/** A request the assistant refuses by rule (limit, closed conversation, stale action). */
export class AssistantError extends Error {
  constructor(readonly code: AssistantErrorCode) {
    super(code)
    this.name = 'AssistantError'
  }
}

export interface AssistantOptions {
  store: ConversationStore
  tickets: TicketsClient
  agent: NexoAgent
  now?: () => Date
}

export interface TurnOptions {
  onEvent?: (event: TurnEvent) => void
}

export type ViewPart = Exclude<MessagePart, { type: 'draft' }> | { type: 'draft'; draft: Draft }

export interface ViewMessage {
  id: number
  role: StoredMessage['role']
  source: MessageSource | null
  parts: ViewPart[]
  turnId: string | null
  createdAt: Date
}

export interface ConversationView {
  id: string
  state: ConversationState
  messageCount: number
  messageLimit: number
  limitReached: boolean
  handoff: Handoff | null
  messages: ViewMessage[]
  turns: AgentTurn[]
}

export interface TurnResult {
  messages: ViewMessage[]
  turn: AgentTurn | null
}

interface Decision {
  trigger: TurnTrigger
  intent: Intent
  understanding: string
  action: Action
  confidence: number | null
  rationale: string
}

interface Finished {
  message: StoredMessage
  turn: AgentTurn
}

const DRAFT_KINDS: Readonly<
  Record<DraftKind, { intent: Intent; proposed: Action; confirmed: Action }>
> = {
  create: { intent: 'abrir_chamado', proposed: 'propor_rascunho', confirmed: 'criar_chamado' },
  update: {
    intent: 'complementar_chamado',
    proposed: 'propor_complemento',
    confirmed: 'atualizar_chamado',
  },
  reopen: {
    intent: 'reabrir_chamado',
    proposed: 'propor_reabertura',
    confirmed: 'reabrir_chamado',
  },
}

const LOW_CONFIDENCE_TEXT =
  'Não tenho segurança para resolver isso sozinho, então chamei um analista. Ele já recebe o resumo da nossa conversa; pode continuar escrevendo aqui que as mensagens vão direto para ele.'
const LEGACY_FAILURE_TEXT =
  'O sistema de chamados está instável agora e não respondeu. Tente de novo em instantes.'
const MODEL_FAILURE_TEXT =
  'Estou com instabilidade para responder agora. Pode mandar a mensagem de novo em instantes? Ela não conta para o seu limite.'

const handoffNotice = (team: string) =>
  `Chamei um analista do ${team}. Ele já recebe o resumo do caso; pode continuar escrevendo aqui que as mensagens vão direto para ele.`

const draftIdsOf = (messages: readonly StoredMessage[]) =>
  messages.flatMap((message) => partsOfType(message.parts, 'draft').map((part) => part.draftId))

const isUnsure = (confidence: number | null | undefined) =>
  confidence !== null && confidence !== undefined && confidence < CONFIDENCE_THRESHOLD

function deriveAction(recorder: TurnRecorder, intent: Intent, text: string): Action {
  if (recorder.handoff) return 'transferir'
  if (recorder.draft) return DRAFT_KINDS[recorder.draft.payload.kind].proposed
  if (intent === 'fora_de_escopo') return 'redirecionar'
  if (recorder.tickets.length > 0) return 'mostrar_chamado'
  if (recorder.choice) return 'listar_chamados'
  if (recorder.options) return 'perguntar'
  if (recorder.rules.has('central_de_ajuda')) return 'responder_com_artigo'
  return text.includes('?') ? 'perguntar' : 'responder'
}

function composeParts(recorder: TurnRecorder, text: string): MessagePart[] {
  const parts: MessagePart[] = recorder.tickets.map((ticket) => ({ type: 'ticket', ticket }))
  if (text) parts.push({ type: 'text', text })
  const overdue = recorder.tickets.find((ticket) => ticket.overdue)
  if (overdue) {
    parts.push(overdueOffer(overdue.id))
    recorder.rule('transferencia')
  } else if (recorder.options) {
    parts.push(recorder.options)
  }
  if (recorder.choice) parts.push(recorder.choice)
  if (recorder.draft) parts.push({ type: 'draft', draftId: recorder.draft.id })
  if (recorder.legacyFailed) {
    parts.push({ type: 'notice', tone: 'error', text: LEGACY_FAILURE_TEXT })
  }
  return parts
}

function confirmationText({ payload }: Draft, ticket: Ticket, at: Date): string {
  const sla = ticketSla(ticket, at)
  const due = sla ? ` A próxima resposta chega até ${formatDateTime(sla.dueAt)}.` : ''
  if (payload.kind === 'create') {
    return `Pronto! Abri o ${ticket.id} com prioridade ${PRIORITY_LABELS[ticket.priority].toLowerCase()}.${due}`
  }
  if (payload.kind === 'update') return `Pronto! Adicionei a informação ao ${ticket.id}.${due}`
  return `Pronto! Reabri o ${ticket.id}; o prazo recomeça.${due}`
}

function applyDraft(
  tickets: TicketsClient,
  employee: Employee,
  conversation: Conversation,
  draft: Draft,
  recorder: TurnRecorder,
) {
  const idempotencyKey = `draft-${conversation.id}-${String(draft.id)}`
  const { payload } = draft
  const write = (onRetry: () => void): Promise<Ticket> => {
    const options = { idempotencyKey, onRetry }
    if (payload.kind === 'create') return tickets.createTicket(employee.id, payload.ticket, options)
    if (payload.kind === 'update') {
      const update = { author: 'funcionario' as const, message: payload.message }
      return tickets.addUpdate(employee.id, payload.ticketId, update, options)
    }
    return tickets.reopenTicket(employee.id, payload.ticketId, { reason: payload.reason }, options)
  }
  const label = payload.kind === 'create' ? 'criou o chamado' : `aplicou no ${payload.ticketId}`
  return recorder.step<Ticket | null>(
    { tool: 'confirmar_rascunho', label, input: draft.label },
    async (onRetry) => {
      try {
        const ticket = await write(onRetry)
        return { output: ticket.id, rule: 'abertura', result: ticket }
      } catch (error) {
        const refused =
          error instanceof TicketNotFoundError ||
          error instanceof TicketConflictError ||
          error instanceof TicketRequestError
        if (!refused) throw error
        return {
          status: 'bloqueado',
          output:
            error instanceof TicketConflictError
              ? 'o chamado mudou e a alteração não vale mais'
              : 'o sistema de chamados recusou a alteração',
          rule: payload.kind === 'reopen' ? 'reabertura' : 'abertura',
          result: null,
        }
      }
    },
  )
}

/** The Nexo Assist runtime: guardrails, agent turns and the structured actions that skip the LLM. */
export function createAssistant({
  store,
  tickets,
  agent,
  now = () => new Date(),
}: AssistantOptions) {
  async function draftsById(messages: readonly StoredMessage[]) {
    const drafts = await store.drafts(draftIdsOf(messages))
    return new Map(drafts.map((draft) => [draft.id, draft]))
  }

  async function respond(messages: readonly StoredMessage[], turn: AgentTurn | null) {
    const drafts = await draftsById(messages)
    const hydrated = messages.map(({ id, role, source, parts, turnId, createdAt }) => ({
      id,
      role,
      source,
      turnId,
      createdAt,
      parts: parts.flatMap((part): ViewPart[] => {
        if (part.type !== 'draft') return [part]
        const draft = drafts.get(part.draftId)
        return draft ? [{ type: 'draft', draft }] : []
      }),
    }))
    return { messages: hydrated, turn }
  }

  const instantUsage = (startedAt: number): AgentTurn['usage'] => ({
    model: null,
    inputTokens: 0,
    outputTokens: 0,
    costUsd: 0,
    latencyMs: Math.round(performance.now() - startedAt),
  })

  async function finish(
    conversation: Conversation,
    decision: Decision,
    parts: MessagePart[],
    {
      recorder,
      usage,
      status = 'ok',
    }: { recorder: TurnRecorder; usage: AgentTurn['usage']; status?: AgentTurn['status'] },
  ): Promise<Finished> {
    const turn: AgentTurn = {
      id: randomUUID(),
      conversationId: conversation.id,
      ...decision,
      rules: [...recorder.rules],
      steps: recorder.steps,
      usage,
      status,
      createdAt: now(),
    }
    const [message] = await Promise.all([
      store.appendMessage(conversation.id, { role: 'agent', parts, turnId: turn.id }),
      store.saveTurn(turn),
    ])
    return { message, turn }
  }

  async function caseSummary(
    conversation: Conversation,
    employee: Employee,
    reason: HandoffReason,
  ) {
    const understood = await store.recentUnderstandings(conversation.id, 3)
    return [
      `Motivo: ${HANDOFF_REASON_LABELS[reason]}.`,
      `${employee.name} (${employee.department}), ${employee.device.model} com ${employee.device.os}.`,
      understood.length ? `O que o agent entendeu: ${understood.join(' · ')}` : null,
    ]
      .filter(Boolean)
      .join('\n')
  }

  async function lockTurn(employee: Employee): Promise<TurnLock | Conversation> {
    const lock = await store.acquireTurn(employee.id)
    if (lock) return lock
    const current = await store.current(employee.id)
    if (!agentCanAnswer(current.state)) return current
    const retried = current.busyUntil ? null : await store.acquireTurn(employee.id)
    if (!retried) throw new AssistantError('ocupado')
    return retried
  }

  async function withAgentTurn<T>(
    employee: Employee,
    run: (conversation: Conversation) => Promise<T>,
  ): Promise<T> {
    const lock = await lockTurn(employee)
    if (!('token' in lock)) {
      throw new AssistantError(
        lock.state === 'encerrada' ? 'conversa_encerrada' : 'conversa_com_analista',
      )
    }
    try {
      return await run(lock.conversation)
    } finally {
      await store.releaseTurn(lock)
    }
  }

  const assertBelowLimit = (conversation: Conversation) => {
    if (conversation.messageCount >= MESSAGE_LIMIT) throw new AssistantError('limite_atingido')
  }

  async function view(employee: Employee): Promise<ConversationView> {
    const conversation = await store.current(employee.id)
    const [messages, turns] = await Promise.all([
      store.allMessages(conversation.id),
      store.turns(conversation.id),
    ])
    return {
      id: conversation.id,
      state: conversation.state,
      messageCount: conversation.messageCount,
      messageLimit: MESSAGE_LIMIT,
      limitReached: conversation.messageCount >= MESSAGE_LIMIT,
      handoff: conversation.handoff,
      messages: (await respond(messages, null)).messages,
      turns,
    }
  }

  async function runAgentTurn(
    employee: Employee,
    conversation: Conversation,
    trigger: TurnTrigger,
    onEvent?: (event: TurnEvent) => void,
  ): Promise<Finished & { answered: boolean }> {
    const startedAt = performance.now()
    const at = now()
    const recorder = new TurnRecorder(onEvent)
    const [recent, pendingDraft] = await Promise.all([
      store.recentMessages(conversation.id, HISTORY_LIMIT),
      store.pendingDraft(conversation.id),
    ])
    const [drafts, turns] = await Promise.all([
      draftsById(recent),
      store.turnsById(recent.flatMap((message) => (message.turnId ? [message.turnId] : []))),
    ])
    const requestContext = new RequestContext<TurnRequestContext>()
    requestContext.set('turn', {
      store,
      tickets,
      reads: turnTicketReads(tickets, employee.id),
      employee,
      conversation,
      now: at,
      recorder,
    })
    const handoffContext: HandoffContext = { store, tickets, recorder, conversation, now: at }

    let text = ''
    let usage = instantUsage(startedAt)
    let failed = false
    try {
      const stream = await agent.stream(toModelMessages(recent, drafts, turns), {
        requestContext,
        system: contextBlock(employee, conversation, pendingDraft, at),
        maxSteps: MAX_STEPS,
        toolCallConcurrency: 1,
        modelSettings: { timeout: { stepMs: STEP_TIMEOUT_MS, totalMs: TURN_TIMEOUT_MS } },
      })
      for await (const delta of stream.textStream) {
        text += delta
        recorder.emit({ type: 'text', delta })
      }
      const output = await stream.getFullOutput()
      if (output.error) throw output.error
      const model = output.response.modelId ?? null
      const inputTokens = output.totalUsage.inputTokens ?? 0
      const outputTokens = output.totalUsage.outputTokens ?? 0
      usage = {
        model,
        inputTokens,
        outputTokens,
        costUsd: estimateCostUsd(model, inputTokens, outputTokens),
        latencyMs: Math.round(performance.now() - startedAt),
      }
    } catch (error) {
      console.error('[nexo-agent] turno falhou', error)
      failed = true
      recorder.closed = true
    }

    const understanding = recorder.understanding
    if (failed && !recorder.acted) {
      const finished = await finish(
        conversation,
        {
          trigger,
          intent: understanding?.intent ?? 'conversa',
          understanding: understanding?.understanding ?? 'O modelo não respondeu.',
          action: 'responder',
          confidence: understanding?.confidence ?? null,
          rationale: 'Falha ao chamar o modelo de linguagem; a mensagem não conta para o limite.',
        },
        [{ type: 'notice', tone: 'error', text: MODEL_FAILURE_TEXT }],
        { recorder, usage: instantUsage(startedAt), status: 'erro' },
      )
      return { ...finished, answered: false }
    }

    const intent = understanding?.intent ?? 'conversa'
    const previous = [...turns.values()]
      .filter((turn) => turn.usage.model !== null)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .at(-1)
    const asking = deriveAction(recorder, intent, text) === 'perguntar'
    const lowConfidence =
      isUnsure(understanding?.confidence) && (!asking || isUnsure(previous?.confidence))

    let askedForHelp = false
    if (lowConfidence && understanding && !recorder.handoff) {
      const summary = await caseSummary(conversation, employee, 'baixa_confianca')
      askedForHelp =
        (await handOff(handoffContext, {
          reason: 'baixa_confianca',
          summary: `${summary}\nÚltima mensagem: ${understanding.understanding}`,
          ticketIds: [],
          confidence: understanding.confidence,
          actor: 'agent',
        })) !== null
    }
    if (intent === 'fora_de_escopo') recorder.rule('escopo')
    if (recorder.draft && (intent === 'fora_de_escopo' || lowConfidence)) {
      await store.setDraftStatus(recorder.draft.id, ['pendente'], 'expirado')
      recorder.draft = null
    }

    const handoffText = recorder.handoff ? handoffNotice(recorder.handoff.team) : ''
    const finalText = askedForHelp ? LOW_CONFIDENCE_TEXT : stripAnnotations(text) || handoffText
    const parts: MessagePart[] = askedForHelp
      ? [
          ...recorder.tickets.map((ticket) => ({ type: 'ticket' as const, ticket })),
          { type: 'text', text: finalText },
        ]
      : composeParts(recorder, finalText)
    const finished = await finish(
      conversation,
      {
        trigger,
        intent,
        understanding:
          understanding?.understanding ?? 'O agent não registrou o entendimento neste turno.',
        action: deriveAction(recorder, intent, finalText),
        confidence: understanding?.confidence ?? null,
        rationale: understanding?.rationale ?? '',
      },
      parts.length > 0 ? parts : [{ type: 'notice', tone: 'error', text: MODEL_FAILURE_TEXT }],
      { recorder, usage, status: failed ? 'erro' : 'ok' },
    )
    return { ...finished, answered: true }
  }

  async function latestAgentMessage(conversation: Conversation, messageId: number) {
    const [latest] = await store.recentMessages(conversation.id, 1)
    if (latest?.id !== messageId || latest.role !== 'agent') {
      throw new AssistantError('acao_invalida')
    }
    return latest
  }

  function employeeSays(conversation: Conversation, text: string, source: MessageSource) {
    return store.appendMessage(conversation.id, {
      role: 'funcionario',
      parts: [{ type: 'text', text }],
      source,
    })
  }

  async function handOffFromUi(
    employee: Employee,
    conversation: Conversation,
    recorder: TurnRecorder,
    request: Omit<HandoffRequest, 'summary'> & { extra?: string },
  ) {
    const summary = await caseSummary(conversation, employee, request.reason)
    return handOff(
      { store, tickets, recorder, conversation, now: now() },
      { ...request, summary: request.extra ? `${summary}\n${request.extra}` : summary },
    )
  }

  async function transferOnRequest(
    employee: Employee,
    conversation: Conversation,
    optionMessage: StoredMessage,
    startedAt: number,
  ): Promise<Finished> {
    const recorder = new TurnRecorder()
    const overdue = partsOfType(optionMessage.parts, 'ticket')
      .filter((part) => part.ticket.overdue)
      .map((part) => part.ticket.id)
    const reason: HandoffReason = overdue.length ? 'chamado_vencido' : 'pedido_do_funcionario'
    const handoff = await handOffFromUi(employee, conversation, recorder, {
      reason,
      ticketIds: overdue,
      actor: 'funcionario',
    })
    if (!handoff) throw new AssistantError('conversa_com_analista')
    return finish(
      conversation,
      {
        trigger: 'opcao',
        intent: 'falar_com_analista',
        understanding: 'O funcionário pediu para falar com um analista.',
        action: 'transferir',
        confidence: 1,
        rationale: `${HANDOFF_REASON_LABELS[reason]}; o agent fica em silêncio até o analista liberar.`,
      },
      [{ type: 'text', text: `Pronto! ${handoffNotice(handoff.team)}` }],
      { recorder, usage: instantUsage(startedAt) },
    )
  }

  function dismiss(conversation: Conversation, startedAt: number): Promise<Finished> {
    return finish(
      conversation,
      {
        trigger: 'opcao',
        intent: 'conversa',
        understanding: 'O funcionário dispensou a oferta.',
        action: 'responder',
        confidence: 1,
        rationale: 'Opção "Não, obrigado": nada a fazer.',
      },
      [{ type: 'text', text: 'Tudo bem! Se precisar de mais alguma coisa, é só escrever.' }],
      { recorder: new TurnRecorder(), usage: instantUsage(startedAt) },
    )
  }

  return {
    view,

    async sendMessage(
      employee: Employee,
      rawText: string,
      { onEvent }: TurnOptions = {},
    ): Promise<TurnResult> {
      const text = rawText.trim()
      if (!text || text.length > MAX_MESSAGE_LENGTH) throw new AssistantError('mensagem_invalida')
      const lock = await lockTurn(employee)
      if (!('token' in lock)) {
        if (lock.state === 'encerrada') throw new AssistantError('conversa_encerrada')
        return respond([await employeeSays(lock, text, 'texto')], null)
      }
      try {
        const { conversation } = lock
        assertBelowLimit(conversation)
        const said = await employeeSays(conversation, text, 'texto')
        const counted = { ...conversation, messageCount: conversation.messageCount + 1 }
        const { message, turn, answered } = await runAgentTurn(
          employee,
          counted,
          'mensagem',
          onEvent,
        )
        if (answered) await store.countMessage(conversation.id)
        return await respond([said, message], turn)
      } finally {
        await store.releaseTurn(lock)
      }
    },

    async chooseOption(
      employee: Employee,
      messageId: number,
      optionId: string,
      { onEvent }: TurnOptions = {},
    ): Promise<TurnResult> {
      const startedAt = performance.now()
      return withAgentTurn(employee, async (conversation) => {
        const source = await latestAgentMessage(conversation, messageId)
        const option = partsOfType(source.parts, 'options')
          .flatMap((part) => part.options)
          .find((candidate) => candidate.id === optionId)
        if (!option) throw new AssistantError('acao_invalida')
        if (option.action === 'reply') assertBelowLimit(conversation)
        const said = await employeeSays(conversation, option.message ?? option.label, 'opcao')
        const { message, turn } =
          option.action === 'transfer'
            ? await transferOnRequest(employee, conversation, source, startedAt)
            : option.action === 'dismiss'
              ? await dismiss(conversation, startedAt)
              : await runAgentTurn(employee, conversation, 'opcao', onEvent)
        return respond([said, message], turn)
      })
    },

    async selectTicket(
      employee: Employee,
      messageId: number,
      ticketId: string,
      { onEvent }: TurnOptions = {},
    ): Promise<TurnResult> {
      return withAgentTurn(employee, async (conversation) => {
        assertBelowLimit(conversation)
        const source = await latestAgentMessage(conversation, messageId)
        const chosen = partsOfType(source.parts, 'ticket_choice')
          .flatMap((part) => part.tickets)
          .find((ticket) => ticket.id === ticketId)
        if (!chosen) throw new AssistantError('acao_invalida')
        const said = await employeeSays(conversation, `${chosen.id} · ${chosen.title}`, 'selecao')
        const { message, turn } = await runAgentTurn(employee, conversation, 'selecao', onEvent)
        return respond([said, message], turn)
      })
    },

    async confirmDraft(employee: Employee, draftId: number): Promise<TurnResult> {
      const startedAt = performance.now()
      return withAgentTurn(employee, async (conversation) => {
        const draft = await store.draft(conversation.id, draftId)
        if (draft?.status !== 'pendente') throw new AssistantError('acao_invalida')
        const at = now()
        const recorder = new TurnRecorder()
        const ticket = await applyDraft(tickets, employee, conversation, draft, recorder)
        const { intent, confirmed } = DRAFT_KINDS[draft.payload.kind]
        const decision: Decision = {
          trigger: 'confirmacao',
          intent,
          understanding: `O funcionário confirmou o rascunho ${draft.label}.`,
          action: confirmed,
          confidence: 1,
          rationale: 'Ação confirmada pelo funcionário no botão; executada sem passar pelo modelo.',
        }

        if (ticket === LEGACY_UNAVAILABLE || ticket === null) {
          const retry = ticket === LEGACY_UNAVAILABLE
          if (!retry) await store.setDraftStatus(draftId, ['pendente'], 'expirado')
          const { message, turn } = await finish(
            conversation,
            decision,
            [
              {
                type: 'notice',
                tone: 'error',
                text: retry
                  ? `O sistema de chamados está instável e não consegui concluir. O rascunho ${draft.label} continua aqui: tente confirmar de novo em instantes.`
                  : `Não deu para aplicar o rascunho ${draft.label}: o chamado mudou desde então. Me conte de novo o que precisa.`,
              },
            ],
            { recorder, usage: instantUsage(startedAt), status: 'erro' },
          )
          return respond([message], turn)
        }

        await Promise.all([
          store.setDraftStatus(draftId, ['pendente'], 'confirmado', ticket.id),
          store.event(conversation.id, 'rascunho_confirmado', 'funcionario', {
            draftId,
            ticketId: ticket.id,
          }),
        ])
        let text = confirmationText(draft, ticket, at)
        if (draft.payload.kind === 'create' && ticket.priority === 'critica') {
          const handoff = await handOffFromUi(employee, conversation, recorder, {
            reason: 'caso_critico',
            ticketIds: [ticket.id],
            actor: 'agent',
            extra: `Chamado aberto: ${ticket.id} — ${ticket.title}`,
          })
          if (handoff) text += ` Como é crítico, já chamei um analista do ${handoff.team}.`
        }
        const { message, turn } = await finish(
          conversation,
          { ...decision, action: recorder.handoff ? 'transferir' : confirmed },
          [
            { type: 'text', text },
            { type: 'ticket', ticket: toTicketCard(ticket, at) },
          ],
          { recorder, usage: instantUsage(startedAt) },
        )
        return respond([message], turn)
      })
    },

    async cancelDraft(employee: Employee, draftId: number): Promise<TurnResult> {
      const startedAt = performance.now()
      return withAgentTurn(employee, async (conversation) => {
        const draft = await store.draft(conversation.id, draftId)
        if (!draft || !(await store.setDraftStatus(draftId, ['pendente'], 'cancelado'))) {
          throw new AssistantError('acao_invalida')
        }
        const { message, turn } = await finish(
          conversation,
          {
            trigger: 'cancelamento',
            intent: DRAFT_KINDS[draft.payload.kind].intent,
            understanding: `O funcionário cancelou o rascunho ${draft.label}.`,
            action: 'cancelar_rascunho',
            confidence: 1,
            rationale: 'Sem confirmação, nada é criado ou alterado.',
          },
          [
            {
              type: 'text',
              text: `Tudo bem, descartei o rascunho ${draft.label}. Se quiser, me conte de novo o que precisa.`,
            },
          ],
          { recorder: new TurnRecorder(), usage: instantUsage(startedAt) },
        )
        return respond([message], turn)
      })
    },

    async startNewConversation(employee: Employee): Promise<ConversationView> {
      const current = await store.current(employee.id)
      if (current.state === 'agent') {
        await withAgentTurn(employee, async (conversation) => {
          const closed =
            conversation.messageCount >= MESSAGE_LIMIT &&
            (await store.transition(conversation.id, 'agent', 'encerrar', 'funcionario'))
          if (!closed) throw new AssistantError('nova_conversa_indisponivel')
        })
      } else if (current.state !== 'encerrada') {
        throw new AssistantError('nova_conversa_indisponivel')
      }
      await store.create(employee.id)
      return view(employee)
    },
  }
}

export type Assistant = ReturnType<typeof createAssistant>
