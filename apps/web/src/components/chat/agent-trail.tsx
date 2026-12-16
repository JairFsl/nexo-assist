import type { Step } from '@nexo/agent'
import { Check, ChevronDown, Loader2, X } from 'lucide-react'
import { cn } from '@/lib/cn'

interface AgentTrailProps {
  steps: readonly Pick<Step, 'label' | 'status'>[]
  working?: boolean
  expanded?: boolean
  controls?: string
  onToggle?: () => void
}

/** "Nexo Assist" status line with the actions the agent took ("consultou seus chamados"…). */
export function AgentTrail({
  steps,
  working = false,
  expanded = false,
  controls,
  onToggle,
}: AgentTrailProps) {
  const unique = steps.filter(
    (step, index) => steps.findIndex((other) => other.label === step.label) === index,
  )
  const content = (
    <>
      <span className="font-semibold text-ink">Nexo Assist</span>
      {unique.map((step) => (
        <span key={step.label} className="inline-flex items-center gap-[5px] text-ink-3">
          {step.status === 'erro' ? (
            <X size={12} aria-label="falhou" className="text-danger" />
          ) : (
            <Check size={12} aria-hidden="true" />
          )}
          {step.label}
        </span>
      ))}
      {working && (
        <span className="inline-flex items-center gap-[5px] text-ink-3">
          <Loader2 size={12} aria-hidden="true" className="animate-spin" />
          {unique.length ? 'trabalhando…' : 'pensando…'}
        </span>
      )}
    </>
  )
  if (!onToggle) {
    return <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-label">{content}</div>
  }
  return (
    <button
      type="button"
      aria-expanded={expanded}
      aria-controls={controls}
      title={expanded ? 'Esconder detalhes da decisão' : 'Ver por que o Nexo Assist fez isso'}
      onClick={onToggle}
      className="group flex flex-wrap items-center gap-x-3 gap-y-1 self-start rounded-md text-left text-label focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cta"
    >
      {content}
      <span className="inline-flex items-center gap-0.5 text-ink-3 group-hover:text-ink-2">
        detalhes
        <ChevronDown
          size={12}
          aria-hidden="true"
          className={cn('transition-transform', expanded && 'rotate-180')}
        />
      </span>
    </button>
  )
}
