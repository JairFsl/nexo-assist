import { randomUUID } from 'node:crypto'
import { RequestContext } from '@mastra/core/request-context'
import {
  DAY_MS,
  formatDateTime,
  formatDeadline,
  HOUR_MS,
  MINUTE_MS,
  PRIORITY_LABELS,
  STATUS_LABELS,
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
  MESSAGE_LIMIT,
  type ConversationState,
  type HandoffReason,
} from './conversation'
import type { Handoff, MessageSource } from './db/schema'
import { handOff, type HandoffContext, type HandoffRequest } from './handoff'
import { HANDOFF_REASON_LABELS } from './labels'
import {
  contextBlock,
  createNoteFilter,
  stripAnnotations,
  toModelMessages,
  withContext,
} from './history'
import {
  DraftEditSchema,
  editDraftPayload,
  overdueOffer,
  partsOfType,
  toTicketCard,
  type Draft,
  type DraftEdit,
  type DraftKind,
  type MessagePart,
  type PartOf,
} from './parts'
import { estimateCostUsd } from './pricing'
import { loadDrafts, toViewMessages, type ViewMessage } from './view'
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
  'devagar',
  'limite_diario',
  'rascunho_invalido',
  'modelo_nao_configurado',
] as const
export type AssistantErrorCode = (typeof ASSISTANT_ERROR_CODES)[number]

/** A request the assistant refuses by rule (limit, closed conversation, stale action). */
export class AssistantError extends Error {
  constructor(readonly code: AssistantErrorCode) {
    super(code)
    this.name = 'AssistantError'
  }
}

export interface UsageLimits {
  modelTurnsPerDay: number
  messagesPerMinute: number
  clientTurnsPerHour: number
}

export const DEFAULT_LIMITS: UsageLimits = {
  modelTurnsPerDay: 150,
  messagesPerMinute: 8,
  clientTurnsPerHour: 40,
}

export interface AssistantOptions {
  store: ConversationStore
  tickets: TicketsClient
  agent: NexoAgent
  now?: () => Date
  limits?: UsageLimits
  /** True when the model's API key is not configured: turns that need the model are refused with a clear code. */
  modelKeyMissing?: boolean
}

export interface TurnOptions {
  onEvent?: (event: TurnEvent) => void
  /** Opaque key of the caller (a hash of the IP), so shared demo accounts are limited per visitor. */
  client?: string
}

export interface ConversationSummary {
  id: string
  state: ConversationState
  busy: boolean
  messageCount: number
  messageLimit: number
  limitReached: boolean
  handoff: Pick<Handoff, 'team' | 'respondBy'> | null
}

export interface ConversationView extends ConversationSummary {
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
  messages: StoredMessage[]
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
const LEGACY_FAILURE_TEXT = 'O sistema de chamados não respondeu agora.'
const MODEL_FAILURE_TEXT =
  'Estou com instabilidade para responder agora. Pode mandar a mensagem de novo em instantes? Ela não conta para o seu limite.'

const UNCHANGED_DRAFT_TEXT =
  'O rascunho acima ainda não inclui essa informação. Use "Editar" no rascunho ou peça para eu montá-lo de novo.'

const DRAFT_CHANGE_CLAIM =
  /\b(atualizei|ajustei|alterei|corrigi|inclu[ií]|acrescentei|adicionei)\b[^.]{0,80}\brascunho\b|\brascunho\b[^.]{0,40}\b(atualizado|ajustado|alterado|corrigido)\b/i

/** Whether the reply claims a draft change that no tool made (the safety net for the model's wording). */
export const claimsDraftChange = (text: string) => DRAFT_CHANGE_CLAIM.test(text)

const lastSaidIn = (messages: readonly StoredMessage[]) => {
  const last = messages.findLast((message) => message.role === 'funcionario')
  return last
    ? partsOfType(last.parts, 'text')
        .map((part) => part.text)
        .join('\n') || null
    : null
}

const withoutInputs = (turn: AgentTurn): AgentTurn => ({
  ...turn,
  steps: turn.steps.map((step) => ({ ...step, input: null })),
})

const ANALYST_OFFER: MessagePart = {
  type: 'options',
  question: null,
  options: [{ id: 'analista', label: 'Falar com um analista', action: 'transfer' }],
}

const handoffNotice = (team: string) =>
  `Chamei um analista do ${team}. Ele já recebe o resumo do caso; pode continuar escrevendo aqui que as mensagens vão direto para ele.`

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

const legacyRetry = (lastSaid: string | null): MessagePart => ({
  type: 'options',
  question: null,
  options: [
    ...(lastSaid
      ? [{ id: 'tentar', label: 'Tentar de novo', action: 'reply' as const, message: lastSaid }]
      : []),
    { id: 'analista', label: 'Falar com um analista', action: 'transfer' },
  ],
})

const comparable = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .toLowerCase()

/** Drops the options' question when the reply text already asks it, so it is not shown twice. */
function withoutRepeatedQuestion(options: PartOf<'options'>, text: string): PartOf<'options'> {
  const question = options.question ? comparable(options.question) : ''
  return question && comparable(text).includes(question) ? { ...options, question: null } : options
}

function composeParts(
  recorder: TurnRecorder,
  text: string,
  lastSaid: string | null,
): MessagePart[] {
  const parts: MessagePart[] = recorder.tickets.map((ticket) => ({ type: 'ticket', ticket }))
  if (text) parts.push({ type: 'text', text })
  const overdue = recorder.tickets.find((ticket) => ticket.overdue)
  if (overdue) {
    parts.push(overdueOffer(overdue.id))
    recorder.rule('transferencia')
  } else if (recorder.options) {
    parts.push(withoutRepeatedQuestion(recorder.options, text))
  }
  if (recorder.choice) parts.push(recorder.choice)
  if (recorder.draft) parts.push({ type: 'draft', draftId: recorder.draft.id })
  if (recorder.legacyFailed) {
    parts.push({ type: 'notice', tone: 'error', text: LEGACY_FAILURE_TEXT })
    if (!overdue) parts.push(legacyRetry(lastSaid))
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
  limits = DEFAULT_LIMITS,
  modelKeyMissing = false,
}: AssistantOptions) {
  async function assertWithinUsage(employee: Employee, client: string | undefined) {
    if (modelKeyMissing) throw new AssistantError('modelo_nao_configurado')
    const at = now().getTime()
    const [recent, today, fromClient] = await Promise.all([
      store.modelTurnsSince(new Date(at - MINUTE_MS), employee.id),
      store.modelTurnsSince(new Date(at - DAY_MS)),
      client ? store.clientHitsSince(client, new Date(at - HOUR_MS)) : 0,
    ])
    if (recent >= limits.messagesPerMinute) throw new AssistantError('devagar')
    if (today >= limits.modelTurnsPerDay) throw new AssistantError('limite_diario')
    if (fromClient >= limits.clientTurnsPerHour) throw new AssistantError('devagar')
    if (client) await store.recordClientHit(client)
  }

  async function assertAnalystPace(employee: Employee) {
    const typed = await store.typedMessagesSince(employee.id, new Date(now().getTime() - MINUTE_MS))
    if (typed >= limits.messagesPerMinute * 2) throw new AssistantError('devagar')
  }

  const draftsById = (messages: readonly StoredMessage[]) => loadDrafts(store, messages)

  async function respond(messages: readonly StoredMessage[], turn: AgentTurn | null) {
    return { messages: await toViewMessages(store, messages), turn: turn && withoutInputs(turn) }
  }

  const instantUsage = (startedAt: number): AgentTurn['usage'] => ({
    model: null,
    inputTokens: 0,
    cachedInputTokens: 0,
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
    if (!recorder.handoff) return { messages: [message], turn }
    const { team, respondBy } = recorder.handoff
    const notice = await store.appendMessage(conversation.id, {
      role: 'sistema',
      parts: [
        {
          type: 'notice',
          tone: 'info',
          text: `Transferida para o ${team} · um analista entra em contato até ${formatDeadline(new Date(respondBy), now())}`,
        },
      ],
    })
    return { messages: [message, notice], turn }
  }

  async function caseSummary(
    conversation: Conversation,
    employee: Employee,
    reason: HandoffReason,
    ticketIds: readonly string[] = [],
  ) {
    const [understood, recent] = await Promise.all([
      store.recentUnderstandings(conversation.id, 1),
      store.recentMessages(conversation.id, 12),
    ])
    const said = recent
      .filter((message) => message.role === 'funcionario' && message.source === 'texto')
      .slice(-2)
      .flatMap((message) => partsOfType(message.parts, 'text').map((part) => `"${part.text}"`))
    const cards = new Map(
      recent.flatMap((message) =>
        partsOfType(message.parts, 'ticket').map(({ ticket }) => [ticket.id, ticket] as const),
      ),
    )
    const involved = ticketIds.map((id) => {
      const card = cards.get(id)
      if (!card) return id
      const sla =
        card.overdue && card.dueAt
          ? `, prazo vencido desde ${formatDateTime(new Date(card.dueAt))}`
          : ''
      return `${id} — ${card.title} (${STATUS_LABELS[card.status].toLowerCase()}${sla})`
    })
    return [
      `Motivo: ${HANDOFF_REASON_LABELS[reason]}.`,
      `${employee.name} (${employee.department}), ${employee.device.model} com ${employee.device.os}.`,
      involved.length ? `Chamados envolvidos: ${involved.join('; ')}.` : null,
      understood[0] ? `Pedido atual: ${understood[0]}` : null,
      said.length ? `Últimas mensagens do funcionário: ${said.join(' · ')}` : null,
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

  const summarize = (conversation: Conversation): ConversationSummary => ({
    id: conversation.id,
    state: conversation.state,
    busy: conversation.busyUntil !== null && conversation.busyUntil.getTime() > now().getTime(),
    messageCount: conversation.messageCount,
    messageLimit: MESSAGE_LIMIT,
    limitReached: conversation.messageCount >= MESSAGE_LIMIT,
    handoff: conversation.handoff && {
      team: conversation.handoff.team,
      respondBy: conversation.handoff.respondBy,
    },
  })

  async function view(employee: Employee): Promise<ConversationView> {
    const conversation = await store.current(employee.id)
    await store.touchEmployee(conversation.id)
    const [messages, turns] = await Promise.all([
      store.allMessages(conversation.id),
      store.turns(conversation.id),
    ])
    return {
      ...summarize(conversation),
      messages: (await respond(messages, null)).messages,
      turns: turns.map(withoutInputs),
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
      const history = toModelMessages(recent, drafts, turns)
      const context = contextBlock(employee, conversation, pendingDraft, at)
      const stream = await agent.stream(withContext(history, context), {
        requestContext,
        maxSteps: MAX_STEPS,
        toolCallConcurrency: 1,
        modelSettings: { timeout: { stepMs: STEP_TIMEOUT_MS, totalMs: TURN_TIMEOUT_MS } },
      })
      const notes = createNoteFilter()
      for await (const delta of stream.textStream) {
        text += delta
        const visible = notes.push(delta)
        if (visible) recorder.emit({ type: 'text', delta: visible })
      }
      const rest = notes.flush()
      if (rest) recorder.emit({ type: 'text', delta: rest })
      const output = await stream.getFullOutput()
      if (output.error) throw output.error
      const model = output.response.modelId ?? null
      const inputTokens = output.totalUsage.inputTokens ?? 0
      const outputTokens = output.totalUsage.outputTokens ?? 0
      usage = {
        model,
        inputTokens,
        cachedInputTokens: output.totalUsage.cachedInputTokens ?? 0,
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
        [{ type: 'notice', tone: 'error', text: MODEL_FAILURE_TEXT }, ANALYST_OFFER],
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
      : composeParts(recorder, finalText, lastSaidIn(recent))
    if (pendingDraft && !recorder.draft && claimsDraftChange(finalText)) {
      parts.push({ type: 'notice', tone: 'info', text: UNCHANGED_DRAFT_TEXT })
    }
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
    const summary = await caseSummary(conversation, employee, request.reason, request.ticketIds)
    return handOff(
      { store, tickets, recorder, conversation, now: now() },
      { ...request, summary: request.extra ? `${summary}\n${request.extra}` : summary },
    )
  }

  async function transferOnRequest(
    employee: Employee,
    conversation: Conversation,
    optionMessage: StoredMessage | null,
    startedAt: number,
  ): Promise<Finished> {
    const recorder = new TurnRecorder()
    const overdue = partsOfType(optionMessage?.parts ?? [], 'ticket')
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

    async typing(employee: Employee) {
      const conversation = await store.current(employee.id)
      await store.touchEmployee(conversation.id, { typing: true })
    },

    async summary(employee: Employee): Promise<ConversationSummary & { drafts: Draft[] }> {
      const conversation = await store.current(employee.id)
      return { ...summarize(conversation), drafts: await store.conversationDrafts(conversation.id) }
    },

    async sendMessage(
      employee: Employee,
      rawText: string,
      { onEvent, client }: TurnOptions = {},
    ): Promise<TurnResult> {
      const text = rawText.trim()
      if (!text || text.length > MAX_MESSAGE_LENGTH) throw new AssistantError('mensagem_invalida')
      const lock = await lockTurn(employee)
      if (!('token' in lock)) {
        if (lock.state === 'encerrada') throw new AssistantError('conversa_encerrada')
        await assertAnalystPace(employee)
        return respond([await employeeSays(lock, text, 'texto')], null)
      }
      try {
        const { conversation } = lock
        assertBelowLimit(conversation)
        await assertWithinUsage(employee, client)
        const said = await employeeSays(conversation, text, 'texto')
        const counted = { ...conversation, messageCount: conversation.messageCount + 1 }
        const { messages, turn, answered } = await runAgentTurn(
          employee,
          counted,
          'mensagem',
          onEvent,
        )
        if (answered) await store.countMessage(conversation.id)
        return await respond([said, ...messages], turn)
      } finally {
        await store.releaseTurn(lock)
      }
    },

    async chooseOption(
      employee: Employee,
      messageId: number,
      optionId: string,
      { onEvent, client }: TurnOptions = {},
    ): Promise<TurnResult> {
      const startedAt = performance.now()
      return withAgentTurn(employee, async (conversation) => {
        const source = await latestAgentMessage(conversation, messageId)
        const option = partsOfType(source.parts, 'options')
          .flatMap((part) => part.options)
          .find((candidate) => candidate.id === optionId)
        if (!option) throw new AssistantError('acao_invalida')
        if (option.action === 'reply') {
          assertBelowLimit(conversation)
          await assertWithinUsage(employee, client)
        }
        const said = await employeeSays(conversation, option.message ?? option.label, 'opcao')
        const { messages, turn } =
          option.action === 'transfer'
            ? await transferOnRequest(employee, conversation, source, startedAt)
            : option.action === 'dismiss'
              ? await dismiss(conversation, startedAt)
              : await runAgentTurn(employee, conversation, 'opcao', onEvent)
        return respond([said, ...messages], turn)
      })
    },

    async requestAnalyst(employee: Employee): Promise<TurnResult> {
      const startedAt = performance.now()
      return withAgentTurn(employee, async (conversation) => {
        const said = await employeeSays(conversation, 'Quero falar com um analista', 'opcao')
        const { messages, turn } = await transferOnRequest(employee, conversation, null, startedAt)
        return respond([said, ...messages], turn)
      })
    },

    async selectTicket(
      employee: Employee,
      messageId: number,
      ticketId: string,
      { onEvent, client }: TurnOptions = {},
    ): Promise<TurnResult> {
      return withAgentTurn(employee, async (conversation) => {
        assertBelowLimit(conversation)
        await assertWithinUsage(employee, client)
        const source = await latestAgentMessage(conversation, messageId)
        const chosen = partsOfType(source.parts, 'ticket_choice')
          .flatMap((part) => part.tickets)
          .find((ticket) => ticket.id === ticketId)
        if (!chosen) throw new AssistantError('acao_invalida')
        const said = await employeeSays(conversation, `${chosen.id} · ${chosen.title}`, 'selecao')
        const { messages, turn } = await runAgentTurn(employee, conversation, 'selecao', onEvent)
        return respond([said, ...messages], turn)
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
          const { messages, turn } = await finish(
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
          return respond(messages, turn)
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
        const { messages, turn } = await finish(
          conversation,
          { ...decision, action: recorder.handoff ? 'transferir' : confirmed },
          [
            { type: 'text', text },
            { type: 'ticket', ticket: toTicketCard(ticket, at) },
          ],
          { recorder, usage: instantUsage(startedAt) },
        )
        return respond(messages, turn)
      })
    },

    async editDraft(employee: Employee, draftId: number, edit: DraftEdit): Promise<Draft> {
      const parsed = DraftEditSchema.safeParse(edit)
      if (!parsed.success) throw new AssistantError('rascunho_invalido')
      return withAgentTurn(employee, async (conversation) => {
        const draft = await store.draft(conversation.id, draftId)
        if (draft?.status !== 'pendente') throw new AssistantError('acao_invalida')
        const updated = await store.updatePendingDraft(
          draftId,
          editDraftPayload(draft.payload, parsed.data),
        )
        if (!updated) throw new AssistantError('acao_invalida')
        await store.event(conversation.id, 'rascunho_editado', 'funcionario', { draftId })
        return updated
      })
    },

    async cancelDraft(employee: Employee, draftId: number): Promise<TurnResult> {
      const startedAt = performance.now()
      return withAgentTurn(employee, async (conversation) => {
        const draft = await store.draft(conversation.id, draftId)
        if (!draft || !(await store.setDraftStatus(draftId, ['pendente'], 'cancelado'))) {
          throw new AssistantError('acao_invalida')
        }
        const { messages, turn } = await finish(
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
        return respond(messages, turn)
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
