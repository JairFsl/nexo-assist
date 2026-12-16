import type { Employee, Ticket, TicketDetail } from '@nexo/domain'
import { TicketServiceUnavailableError, type TicketsClient } from '@nexo/tickets-client'
import type { Handoff } from './db/schema'
import type { Draft, Option, PartOf, TicketCard } from './parts'
import type { Intent, RuleId, Step, StepStatus } from './protocol'
import type { Conversation, ConversationStore } from './store'

export interface Understanding {
  intent: Intent
  understanding: string
  confidence: number
  rationale: string
}

export type TurnEvent = { type: 'step'; step: Step } | { type: 'text'; delta: string }

export interface StepOutcome<T> {
  status?: StepStatus
  output: string
  rule?: RuleId | null
  result: T
}

export interface StepSpec {
  tool: string
  label: string
  input?: string | null
}

const UNAVAILABLE_OUTPUT = 'o sistema de chamados não respondeu, mesmo tentando de novo'

export const LEGACY_UNAVAILABLE = Symbol('legacy-unavailable')

/** Raised when a tool tries to act after its turn ended (timeout or failure), so nothing changes unseen. */
export class TurnClosedError extends Error {
  constructor() {
    super('O turno do agent já terminou')
    this.name = 'TurnClosedError'
  }
}

/** Everything one agent turn did, collected for the decision record and the reply. */
export class TurnRecorder {
  understanding: Understanding | null = null
  readonly steps: Step[] = []
  readonly rules = new Set<RuleId>()
  readonly tickets: TicketCard[] = []
  choice: PartOf<'ticket_choice'> | null = null
  options: PartOf<'options'> | null = null
  draft: Draft | null = null
  handoff: Handoff | null = null
  legacyFailed = false
  closed = false

  constructor(private readonly onEvent: (event: TurnEvent) => void = () => undefined) {}

  emit(event: TurnEvent) {
    this.onEvent(event)
  }

  get acted(): boolean {
    return this.tickets.length > 0 || [this.choice, this.draft, this.handoff].some(Boolean)
  }

  rule(rule: RuleId) {
    this.rules.add(rule)
  }

  showTicket(card: TicketCard) {
    if (!this.tickets.some((shown) => shown.id === card.id)) this.tickets.push(card)
  }

  ask(question: string | null, options: Option[]) {
    this.options = { type: 'options', question, options }
  }

  note(
    spec: StepSpec,
    { status = 'ok', output, rule = null }: Omit<StepOutcome<unknown>, 'result'>,
  ) {
    this.record(spec, status, output, rule, 0, 0)
  }

  async step<T>(
    spec: StepSpec,
    run: (onRetry: () => void) => Promise<StepOutcome<T>>,
  ): Promise<T | typeof LEGACY_UNAVAILABLE> {
    if (this.closed) throw new TurnClosedError()
    const startedAt = performance.now()
    let retries = 0
    const elapsed = () => Math.round(performance.now() - startedAt)
    try {
      const outcome = await run(() => retries++)
      this.record(
        spec,
        outcome.status ?? 'ok',
        outcome.output,
        outcome.rule ?? null,
        retries,
        elapsed(),
      )
      return outcome.result
    } catch (error) {
      if (!(error instanceof TicketServiceUnavailableError)) throw error
      this.legacyFailed = true
      this.record(spec, 'erro', UNAVAILABLE_OUTPUT, null, retries, elapsed())
      return LEGACY_UNAVAILABLE
    }
  }

  private record(
    { tool, label, input = null }: StepSpec,
    status: StepStatus,
    output: string,
    rule: RuleId | null,
    retries: number,
    durationMs: number,
  ) {
    const step: Step = { tool, label, input, status, output, rule, retries, durationMs }
    this.steps.push(step)
    if (rule) this.rules.add(rule)
    this.emit({ type: 'step', step: { ...step, input: null } })
  }
}

export const LEGACY_UNAVAILABLE_RESULT = {
  erro: 'sistema_de_chamados_indisponivel',
  instrucao:
    'Diga ao funcionário, com clareza, que o sistema de chamados está instável e peça para tentar de novo em instantes. Não invente dados.',
} as const

/** Ticket reads of one turn, memoized so tools never repeat a request (or wait out an outage twice). */
export function turnTicketReads(tickets: TicketsClient, employeeId: string) {
  let list: Promise<Ticket[]> | undefined
  const details = new Map<string, Promise<TicketDetail>>()
  return {
    list(onRetry: () => void) {
      list ??= tickets.listTickets(employeeId, { onRetry })
      return list
    },
    get(ticketId: string, onRetry: () => void) {
      let detail = details.get(ticketId)
      if (!detail) {
        detail = tickets.getTicket(employeeId, ticketId, { onRetry })
        details.set(ticketId, detail)
      }
      return detail
    },
  }
}

export interface TurnContext {
  store: ConversationStore
  tickets: TicketsClient
  reads: ReturnType<typeof turnTicketReads>
  employee: Employee
  conversation: Conversation
  now: Date
  recorder: TurnRecorder
}

export interface TurnRequestContext {
  turn: TurnContext
}
