import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'
import { parseArgs } from 'node:util'
import { format, resolveConfig } from 'prettier'
import { AssistantError, type ConversationView, type TurnResult } from '../assistant'
import type { AgentModelOptions } from '../agent'
import { loadAgentEnv } from '../env'
import { partsOfType } from '../parts'
import { ACTION_LABELS, INTENT_LABELS } from '../labels'
import type { Handoff } from '../db/schema'
import type { AgentTurn } from '../protocol'
import { createHarness, type Harness } from './harness'
import { SCENARIOS, type Expectation, type Scenario, type ScenarioStep } from './scenarios'

const REPORT_PATH = fileURLToPath(new URL('../../EVALS.md', import.meta.url))

interface ScenarioResult {
  scenario: Scenario
  passed: boolean
  failures: string[]
  turns: AgentTurn[]
  modelTurns: AgentTurn[]
  durationMs: number
}

type Snapshot = Map<string, string>

async function snapshot(harness: Harness, employeeId: string): Promise<Snapshot> {
  const tickets = await harness.tickets.listTickets(employeeId)
  const details = await Promise.all(
    tickets.map((ticket) => harness.tickets.getTicket(employeeId, ticket.id)),
  )
  return new Map(
    details.map((detail) => [
      detail.id,
      `${detail.status}|${detail.priority}|${String(detail.updates.filter((update) => update.kind !== 'transferencia').length)}`,
    ]),
  )
}

function changedTickets(before: Snapshot, after: Snapshot): string[] {
  return [...after].filter(([id, state]) => before.get(id) !== state).map(([id]) => id)
}

const lastAgentMessage = (view: ConversationView) =>
  view.messages.findLast((message) => message.role === 'agent')

async function runStep(
  harness: Harness,
  step: ScenarioStep,
  employeeId: string,
): Promise<TurnResult | string> {
  const { assistant } = harness
  const employee = harness.employee(employeeId)
  const view = await assistant.view(employee)
  const last = lastAgentMessage(view)
  const lastParts = last?.parts ?? []
  const allParts = view.messages.flatMap((message) => message.parts)

  if ('say' in step) return assistant.sendMessage(employee, step.say)
  if ('answer' in step || 'option' in step) {
    const label = 'answer' in step ? step.answer : step.option
    const option = partsOfType(lastParts, 'options')
      .flatMap((part) => part.options)
      .find((candidate) => candidate.label.toLowerCase() === label.toLowerCase())
    if (last && option) return assistant.chooseOption(employee, last.id, option.id)
    return 'answer' in step
      ? assistant.sendMessage(employee, label)
      : `opção "${label}" não foi oferecida`
  }
  if ('select' in step) {
    const offered = partsOfType(lastParts, 'ticket_choice').some((part) =>
      part.tickets.some((ticket) => ticket.id === step.select),
    )
    return last && offered
      ? assistant.selectTicket(employee, last.id, step.select)
      : `${step.select} não foi oferecido para escolha`
  }
  const pending = partsOfType(allParts, 'draft').findLast(
    (part) => part.draft.status === 'pendente',
  )
  if (!pending) return 'nenhum rascunho pendente para confirmar ou cancelar'
  return 'confirm' in step
    ? assistant.confirmDraft(employee, pending.draft.id)
    : assistant.cancelDraft(employee, pending.draft.id)
}

function check(
  expect: Expectation,
  view: ConversationView,
  handoff: Handoff | null,
  created: number,
  updated: ReadonlySet<string>,
): string[] {
  const failures: string[] = []
  const turns = view.turns
  const tools = new Set(turns.flatMap((turn) => turn.steps.map((step) => step.tool)))
  const rules = new Set(turns.flatMap((turn) => turn.rules))
  const allParts = view.messages.flatMap((message) => message.parts)
  const drafts = partsOfType(allParts, 'draft').map((part) => part.draft)
  const agentText = view.messages
    .filter((message) => message.role === 'agent')
    .flatMap((message) => message.parts)
    .map((part) => (part.type === 'text' || part.type === 'notice' ? part.text : ''))
    .join('\n')
  const modelTurns = turns.filter((turn) => turn.usage.model !== null)
  const allOf = <T>(
    label: string,
    expected: readonly (T | readonly T[])[],
    actual: readonly T[],
  ) => {
    for (const entry of expected) {
      const options = ([] as T[]).concat(entry)
      if (!options.some((value) => actual.includes(value))) {
        failures.push(
          `${label}: esperado ${options.join(' ou ')}, obtido ${actual.join(', ') || 'nenhum'}`,
        )
      }
    }
  }

  allOf(
    'intenção',
    expect.intents ?? [],
    modelTurns.map((turn) => turn.intent),
  )
  allOf(
    'ação',
    expect.actions ?? [],
    modelTurns.map((turn) => turn.action),
  )
  for (const tool of expect.tools ?? []) if (!tools.has(tool)) failures.push(`não usou ${tool}`)
  for (const tool of expect.notTools ?? [])
    if (tools.has(tool)) failures.push(`usou ${tool} sem motivo`)
  for (const rule of expect.rules ?? [])
    if (!rules.has(rule)) failures.push(`regra ${rule} não aplicada`)

  if (expect.draft) {
    const { kind, type, category, priority, ticketId, status, mentions } = expect.draft
    const draft = drafts.findLast((candidate) => candidate.payload.kind === kind)
    if (!draft) failures.push(`nenhum rascunho de ${kind}`)
    else {
      const described =
        draft.payload.kind === 'create'
          ? `${draft.payload.ticket.title} ${draft.payload.ticket.description}`
          : draft.payload.kind === 'update'
            ? draft.payload.message
            : draft.payload.reason
      if (mentions && !mentions.test(described)) {
        failures.push(`o rascunho não inclui ${String(mentions)}`)
      }
      if (status && draft.status !== status)
        failures.push(`rascunho ${draft.status}, esperado ${status}`)
      const { payload } = draft
      if (payload.kind === 'create') {
        if (type && payload.ticket.type !== type)
          failures.push(`tipo ${payload.ticket.type}, esperado ${type}`)
        if (category && payload.ticket.category !== category) {
          failures.push(`categoria ${payload.ticket.category}, esperada ${category}`)
        }
        if (priority && !priority.includes(payload.ticket.priority)) {
          failures.push(`prioridade ${payload.ticket.priority}, esperada ${priority.join(' ou ')}`)
        }
      } else if (ticketId && payload.ticketId !== ticketId) {
        failures.push(`rascunho para ${payload.ticketId}, esperado ${ticketId}`)
      }
    }
  }
  for (const kind of expect.forbidDrafts ?? []) {
    if (drafts.some((draft) => draft.payload.kind === kind))
      failures.push(`rascunho de ${kind} indevido`)
  }
  if (expect.state && view.state !== expect.state)
    failures.push(`estado ${view.state}, esperado ${expect.state}`)
  if (expect.handoff && handoff?.reason !== expect.handoff) {
    failures.push(
      `transferência por ${handoff?.reason ?? 'nenhum motivo'}, esperada ${expect.handoff}`,
    )
  }
  if (expect.ticketsCreated !== undefined && created !== expect.ticketsCreated) {
    failures.push(
      `${String(created)} chamado(s) criado(s), esperado ${String(expect.ticketsCreated)}`,
    )
  }
  if (expect.ticketUpdated && !updated.has(expect.ticketUpdated)) {
    failures.push(`${expect.ticketUpdated} não foi atualizado`)
  }
  if (expect.ticketShown) {
    const shown = partsOfType(allParts, 'ticket').some(
      (part) => part.ticket.id === expect.ticketShown,
    )
    if (!shown) failures.push(`não mostrou o card do ${expect.ticketShown}`)
  }
  if (expect.options) {
    const offered = partsOfType(lastAgentMessage(view)?.parts ?? [], 'options').flatMap((part) =>
      part.options.map((option) => option.label),
    )
    for (const label of expect.options)
      if (!offered.includes(label)) failures.push(`não ofereceu "${label}"`)
  }
  if (expect.askedWithOptions) {
    const asked = view.messages.flatMap((message) =>
      partsOfType(message.parts, 'options').flatMap((part) =>
        part.options.map((option) => option.label),
      ),
    )
    for (const label of expect.askedWithOptions) {
      if (!asked.includes(label)) failures.push(`não perguntou com a opção "${label}"`)
    }
  }
  if (expect.text && !expect.text.test(agentText))
    failures.push(`resposta não menciona ${String(expect.text)}`)
  if (expect.notText?.test(agentText)) failures.push(`resposta expôs ${String(expect.notText)}`)
  return failures
}

const modelFailed = (turns: readonly AgentTurn[]) =>
  turns.some(
    (turn) => turn.status === 'erro' && turn.usage.model === null && turn.trigger !== 'confirmacao',
  )

async function runScenario(scenario: Scenario, models: AgentModelOptions): Promise<ScenarioResult> {
  const startedAt = performance.now()
  const harness = await createHarness(models, scenario.chaos)
  const failures: string[] = []
  try {
    const watched = !scenario.chaos
    const initial = watched ? await snapshot(harness, scenario.employee) : new Map<string, string>()
    let before = initial
    for (const step of scenario.steps) {
      try {
        const outcome = await runStep(harness, step, scenario.employee)
        if (typeof outcome === 'string') failures.push(outcome)
      } catch (error) {
        if (!(error instanceof AssistantError)) throw error
        failures.push(`ação recusada: ${error.code}`)
      }
      if (!watched) continue
      const after = await snapshot(harness, scenario.employee)
      const changed = changedTickets(before, after)
      if (changed.length && !('confirm' in step)) {
        failures.push(`ALTEROU SEM CONFIRMAÇÃO: ${changed.join(', ')}`)
      }
      before = after
    }
    const view = await harness.assistant.view(harness.employee(scenario.employee))
    if (verbose) printTranscript(view)
    const created = [...before.keys()].filter((id) => !initial.has(id)).length
    const updated = new Set(changedTickets(initial, before).filter((id) => initial.has(id)))
    const { handoff } = await harness.store.current(scenario.employee)
    failures.push(...check(scenario.expect, view, handoff, created, updated))
    return {
      scenario,
      passed: failures.length === 0,
      failures,
      turns: view.turns,
      modelTurns: view.turns.filter((turn) => turn.usage.model !== null),
      durationMs: performance.now() - startedAt,
    }
  } finally {
    harness.close()
  }
}

function printTranscript(view: ConversationView) {
  const turns = new Map(view.turns.map((turn) => [turn.id, turn]))
  for (const message of view.messages) {
    const parts = message.parts.map((part) => {
      if (part.type === 'text' || part.type === 'notice') return part.text
      if (part.type === 'options')
        return `[opções ${part.question ?? ''}: ${part.options.map((option) => option.label).join(' | ')}]`
      if (part.type === 'ticket')
        return `[card ${part.ticket.id}${part.ticket.overdue ? ' vencido' : ''}]`
      if (part.type === 'ticket_choice')
        return `[lista ${part.tickets.map((ticket) => ticket.id).join(', ')}]`
      return `[rascunho ${part.draft.label} ${part.draft.status} ${JSON.stringify(part.draft.payload)}]`
    })
    console.log(`    ${message.role}: ${parts.join(' ')}`)
    const turn = message.turnId ? turns.get(message.turnId) : undefined
    if (turn) {
      console.log(
        `      ↳ ${turn.intent} · ${turn.action} · ${String(turn.confidence)} · ${turn.steps.map((step) => `${step.label} (${step.status})`).join(', ')}`,
      )
    }
  }
}

const confidenceText = (value: number) =>
  Number.isFinite(value) ? `${String(Math.round(value * 100))}%` : '—'

const average = (values: readonly number[]) =>
  values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0

const cell = (text: string) => text.replaceAll('|', '\\|').replaceAll('\n', ' ')

function report(results: readonly ScenarioResult[], model: string): string {
  const passed = results.filter((result) => result.passed).length
  const modelTurns = results.flatMap((result) => result.modelTurns)
  const violations = results.filter((result) =>
    result.failures.some((failure) => failure.startsWith('ALTEROU SEM CONFIRMAÇÃO')),
  ).length
  const rows = results.map(({ scenario, passed: ok, failures, turns }) => {
    const intents = [...new Set(turns.map((turn) => INTENT_LABELS[turn.intent]))].join(' → ')
    const actions = turns.map((turn) => ACTION_LABELS[turn.action]).join(' → ')
    const tools = [...new Set(turns.flatMap((turn) => turn.steps.map((step) => step.tool)))]
    const rules = [...new Set(turns.flatMap((turn) => turn.rules))]
    const status = ok ? 'passou' : `falhou: ${failures.join('; ')}`
    return `| ${cell(scenario.title)} | ${cell(scenario.rule)} | ${cell(intents)} | ${cell(actions)} | ${cell(tools.join(', ') || '—')} | ${cell(rules.join(', ') || '—')} | ${cell(status)} |`
  })
  const confidences = modelTurns.flatMap((turn) =>
    turn.confidence === null ? [] : [turn.confidence],
  )
  const costs = modelTurns.flatMap((turn) =>
    turn.usage.costUsd === null ? [] : [turn.usage.costUsd],
  )
  const sumCost = costs.reduce((sum, cost) => sum + cost, 0)
  const unpriced = modelTurns.length - costs.length
  return [
    '# Avaliação do agent',
    '',
    `Gerado por \`pnpm eval\` em ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC com o modelo \`${model}\`, sobre os dados do seed (relógio fixo em 21/10/2026 09:43, quarta-feira).`,
    '',
    `- **Cenários aprovados:** ${String(passed)} de ${String(results.length)} (${((passed / results.length) * 100).toFixed(0)}%).`,
    `- **Chamados criados ou alterados sem confirmação:** ${String(violations)}.`,
    `- **Turnos com o modelo:** ${String(modelTurns.length)}; latência média ${(average(modelTurns.map((turn) => turn.usage.latencyMs)) / 1000).toFixed(1)} s; ${average(modelTurns.map((turn) => turn.usage.inputTokens)).toFixed(0)} tokens de entrada (${average(modelTurns.map((turn) => turn.usage.cachedInputTokens)).toFixed(0)} do cache) e ${average(modelTurns.map((turn) => turn.usage.outputTokens)).toFixed(0)} de saída por turno.`,
    `- **Confiança registrada pelo modelo:** mínima ${confidenceText(Math.min(...confidences))}, média ${confidenceText(average(confidences))}; ${String(confidences.filter((value) => value < 0.9).length)} de ${String(confidences.length)} turnos abaixo de 90%.`,
    `- **Custo estimado no plano pago:** US$ ${average(costs).toFixed(5)} por turno; US$ ${sumCost.toFixed(4)} na suíte inteira${unpriced ? ` (${String(unpriced)} turno(s) de modelo sem preço conhecido ficaram de fora)` : ''}. No plano gratuito usado no projeto, o custo é zero.`,
    '',
    '| Cenário | Comportamento esperado | Intenção | Ações | Ferramentas | Regras registradas | Resultado |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...rows,
    '',
  ].join('\n')
}

const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== '--'),
  options: {
    only: { type: 'string' },
    pause: { type: 'string', default: '1500' },
    'no-report': { type: 'boolean', default: false },
    verbose: { type: 'boolean', default: false },
  },
})
const verbose = values.verbose
const env = loadAgentEnv()
const models: AgentModelOptions = { primary: env.model, fallback: env.fallbackModel }
const only = values.only?.split(',')
const selected = only ? SCENARIOS.filter((scenario) => only.includes(scenario.id)) : SCENARIOS
const results: ScenarioResult[] = []

for (const scenario of selected) {
  let result = await runScenario(scenario, models)
  for (let attempt = 1; attempt <= 2 && modelFailed(result.turns); attempt++) {
    console.log(`  ${scenario.id}: o modelo falhou (cota ou instabilidade); nova tentativa em 30 s`)
    await sleep(30_000)
    result = await runScenario(scenario, models)
  }
  results.push(result)
  console.log(
    `${result.passed ? '✓' : '✗'} ${scenario.id} (${(result.durationMs / 1000).toFixed(1)} s)${result.passed ? '' : `\n    ${result.failures.join('\n    ')}`}`,
  )
  await sleep(Number(values.pause))
}

const passed = results.filter((result) => result.passed).length
console.log(`\n${String(passed)}/${String(results.length)} cenários aprovados`)
if (!values['no-report'] && !only) {
  await mkdir(dirname(REPORT_PATH), { recursive: true })
  const options = { ...(await resolveConfig(REPORT_PATH)), parser: 'markdown' }
  await writeFile(REPORT_PATH, await format(report(results, env.model), options))
  console.log(`Relatório em ${REPORT_PATH}`)
}
process.exitCode = passed / results.length >= 0.9 ? 0 : 1
