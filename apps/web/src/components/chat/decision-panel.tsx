import { ACTION_LABELS, INTENT_LABELS, RULES } from '@nexo/agent/labels'
import { AlertTriangle, Check, CircleSlash, RotateCw, X } from 'lucide-react'
import type { ReactNode } from 'react'
import type { ChatTurn } from '@/lib/chat'
import { cn } from '@/lib/cn'

const TRIGGERS: Readonly<
  Record<ChatTurn['trigger'], readonly [employee: string, analyst: string]>
> = {
  mensagem: ['pela sua mensagem', 'pela mensagem do funcionário'],
  opcao: ['pela opção que você escolheu', 'pela opção que o funcionário escolheu'],
  selecao: ['pelo chamado que você escolheu', 'pelo chamado que o funcionário escolheu'],
  confirmacao: ['pela sua confirmação no botão', 'pela confirmação do funcionário no botão'],
  cancelamento: ['pelo seu cancelamento no botão', 'pelo cancelamento do funcionário no botão'],
}

const usd = (value: number) =>
  `US$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 5, maximumFractionDigits: 5 })}`

const seconds = (ms: number) =>
  `${(ms / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} s`

function ConfidenceLevel({ value }: { value: number | null }) {
  if (value === null) return <span className="text-ink-3">não informada</span>
  const [label, tone, filled] =
    value >= 0.75
      ? (['Alta', 'bg-success', 3] as const)
      : value >= 0.5
        ? (['Média', 'bg-warning', 2] as const)
        : (['Baixa', 'bg-danger', 1] as const)
  return (
    <span className="inline-flex items-center gap-2">
      <span aria-hidden="true" className="flex gap-0.5">
        {[1, 2, 3].map((level) => (
          <span
            key={level}
            className={cn('h-1.5 w-6 rounded-full', level <= filled ? tone : 'bg-line')}
          />
        ))}
      </span>
      <span className="font-medium text-ink">{label}</span>
    </span>
  )
}

function StepIcon({ status }: { status: ChatTurn['steps'][number]['status'] }) {
  if (status === 'erro') return <X size={14} aria-label="falhou" className="text-danger" />
  if (status === 'bloqueado')
    return (
      <CircleSlash size={14} aria-label="bloqueado por uma regra" className="text-warning-text" />
    )
  if (status === 'nao_encontrado')
    return <CircleSlash size={14} aria-label="não encontrado" className="text-ink-3" />
  return <Check size={14} aria-label="concluído" className="text-success" />
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[132px_1fr] gap-3">
      <dt className="text-ink-3">{label}</dt>
      <dd className="text-ink">{children}</dd>
    </div>
  )
}

interface DecisionPanelProps {
  turn: ChatTurn
  technical?: boolean
  id?: string
}

/** Readable record of one agent decision: understanding, action, confidence, reasons, rules, steps and cost. */
export function DecisionPanel({ turn, technical = false, id }: DecisionPanelProps) {
  const { usage } = turn
  return (
    <section
      id={id}
      aria-label="Detalhes da decisão"
      className="flex max-w-[600px] flex-col gap-3 rounded-xl border border-rule bg-desk px-4 py-3 text-ui leading-normal"
    >
      {turn.status === 'erro' && (
        <p className="flex items-center gap-2 font-medium text-danger-text">
          <AlertTriangle size={15} aria-hidden="true" />
          Este turno teve uma falha; o que deu certo aparece abaixo.
        </p>
      )}
      <dl className="flex flex-col gap-2">
        <Row label="O que entendi">
          {turn.understanding}{' '}
          <span className="text-ink-3">({INTENT_LABELS[turn.intent].toLowerCase()})</span>
        </Row>
        <Row label="O que fiz">{ACTION_LABELS[turn.action]}</Row>
        <Row label="Confiança">
          {usage.model === null && turn.confidence === 1 ? (
            <span>
              Ação definida {TRIGGERS[turn.trigger][technical ? 1 : 0]}, sem o modelo de linguagem
            </span>
          ) : (
            <ConfidenceLevel value={turn.confidence} />
          )}
        </Row>
        {turn.rationale && <Row label="Por quê">{turn.rationale}</Row>}
        {turn.rules.length > 0 && (
          <Row label="Regras aplicadas">
            <ul className="flex flex-col gap-0.5">
              {turn.rules.map((rule) => (
                <li key={rule}>{RULES[rule]}</li>
              ))}
            </ul>
          </Row>
        )}
      </dl>
      {turn.steps.length > 0 && (
        <div className="flex flex-col gap-1.5 border-t border-rule pt-3">
          <h4 className="font-semibold text-ink">Passos</h4>
          <ol className="flex flex-col gap-1.5">
            {turn.steps.map((step, index) => (
              <li key={`${step.label}-${String(index)}`} className="flex items-start gap-2">
                <span className="mt-[3px] shrink-0">
                  <StepIcon status={step.status} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="font-medium text-ink">{step.label}</span>
                  <span className="text-ink-2">: {step.output}</span>
                  {step.retries > 0 && (
                    <span className="ml-1 inline-flex items-center gap-1 text-warning-text">
                      <RotateCw size={12} aria-hidden="true" />o sistema de chamados demorou; tentei
                      de novo ({step.retries}×)
                    </span>
                  )}
                  {technical && (
                    <span className="block font-mono text-caption text-ink-3">
                      {step.tool}
                      {step.input ? ` · ${step.input}` : ''}
                    </span>
                  )}
                </span>
                <span className="shrink-0 text-caption text-ink-3">{seconds(step.durationMs)}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
      <p className="border-t border-rule pt-2 text-caption text-ink-3">
        {usage.model
          ? `Modelo ${usage.model} · ${String(usage.inputTokens)} tokens de entrada${usage.cachedInputTokens > 0 ? ` (${String(usage.cachedInputTokens)} do cache)` : ''} e ${String(usage.outputTokens)} de saída · ${usage.costUsd === null ? 'custo não estimado' : usd(usage.costUsd)} · ${seconds(usage.latencyMs)}`
          : `Sem chamada ao modelo de linguagem · ${seconds(usage.latencyMs)}`}
      </p>
    </section>
  )
}
