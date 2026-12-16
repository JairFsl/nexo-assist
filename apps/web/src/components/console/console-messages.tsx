'use client'

import { formatDate, formatTime } from '@nexo/domain/format'
import { PRIORITY_LABELS, STATUS_LABELS } from '@nexo/domain/labels'
import type { DraftStatus } from '@nexo/agent'
import { CheckCheck } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { DecisionPanel } from '@/components/chat/decision-panel'
import { SystemDivider } from '@/components/ui/system-divider'
import type { ChatMessage, ChatPart, ChatTurn } from '@/lib/chat'
import { cn } from '@/lib/cn'
import { systemEventIcon } from '@/lib/system-events'

function partText(part: ChatPart): string {
  return part.type === 'text' || part.type === 'notice' ? part.text : ''
}

const DRAFT_STATUS: Readonly<Record<DraftStatus, string>> = {
  pendente: 'aguardando confirmação',
  confirmado: 'confirmado',
  cancelado: 'cancelado',
  substituido: 'substituído',
  expirado: 'expirado',
}

function CompactPart({ part }: { part: ChatPart }) {
  switch (part.type) {
    case 'text':
      return <p className="whitespace-pre-wrap">{part.text}</p>
    case 'notice':
      return <p className="text-ui text-ink-2 italic">{part.text}</p>
    case 'options':
      return (
        <p className="flex flex-wrap gap-1 text-label">
          {part.question && <span className="w-full font-medium">{part.question}</span>}
          {part.options.map((option) => (
            <span key={option.id} className="rounded-md bg-paper/70 px-1.5 py-0.5 text-ink-2">
              {option.label}
            </span>
          ))}
        </p>
      )
    case 'ticket':
      return (
        <p className="rounded-lg bg-paper/70 px-2.5 py-1.5 text-label text-ink-2">
          <span className="font-semibold text-ink">{part.ticket.id}</span> · {part.ticket.title} ·{' '}
          {STATUS_LABELS[part.ticket.status]}
          {part.ticket.overdue && <span className="text-warning-text"> · prazo vencido</span>}
        </p>
      )
    case 'ticket_choice':
      return (
        <p className="rounded-lg bg-paper/70 px-2.5 py-1.5 text-label text-ink-2">
          Lista para escolher: {part.tickets.map((ticket) => ticket.id).join(', ')}
        </p>
      )
    case 'draft': {
      const { draft } = part
      const title =
        draft.payload.kind === 'create'
          ? draft.payload.ticket.title
          : `${draft.payload.kind === 'update' ? 'Complemento' : 'Reabertura'} do ${draft.payload.ticketId}`
      return (
        <p className="rounded-lg bg-paper/70 px-2.5 py-1.5 text-label text-ink-2">
          <span className="font-semibold text-ink">Rascunho {draft.label}</span> · {title}
          {draft.payload.kind === 'create' &&
            ` · ${PRIORITY_LABELS[draft.payload.ticket.priority]}`}{' '}
          · {DRAFT_STATUS[draft.status]}
          {draft.resultTicketId ? ` (${draft.resultTicketId})` : ''}
        </p>
      )
    }
  }
}

function Bubble({
  side,
  tone,
  at,
  read = false,
  children,
}: {
  side: 'left' | 'right'
  tone: 'paper' | 'agent' | 'analyst'
  at: string
  read?: boolean
  children: ReactNode
}) {
  return (
    <div
      className={cn(
        'flex w-fit max-w-[420px] flex-wrap items-end justify-end gap-x-2.5 gap-y-0.5 px-3 pt-2 pb-1.5 text-body leading-[1.45] text-ink shadow-bubble',
        side === 'left' ? 'rounded-[4px_12px_12px_12px]' : 'rounded-[12px_4px_12px_12px]',
        tone === 'paper' && 'bg-paper',
        tone === 'agent' && 'bg-bubble-agent',
        tone === 'analyst' && 'bg-bubble-human',
      )}
    >
      <div className="min-w-0 flex-1 basis-auto">{children}</div>
      <span className="flex shrink-0 items-center gap-[3px] pb-px text-[11px] text-ink-3">
        {formatTime(new Date(at))}
        {read && <CheckCheck size={14} aria-hidden="true" className="text-primary" />}
      </span>
    </div>
  )
}

interface ConsoleMessagesProps {
  messages: readonly ChatMessage[]
  turns: readonly ChatTurn[]
  analysts: Record<string, { name: string; team: string }>
  now: Date
}

/** Conversation history as the analyst sees it: employee left, agent (IA) and analysts right, system events centered. */
export function ConsoleMessages({ messages, turns, analysts, now }: ConsoleMessagesProps) {
  const [open, setOpen] = useState<string | null>(null)
  const byId = new Map(turns.map((turn) => [turn.id, turn]))
  const days = messages.map((message) => formatDate(new Date(message.createdAt)))

  return (
    <>
      {messages.map((message, index) => {
        const day = days[index] ?? ''
        const dayMarker =
          day !== days[index - 1] ? (
            <div key={`day-${day}`} className="flex justify-center pb-1">
              <span className="rounded-full bg-white/80 px-2.5 py-1 text-note font-medium text-ink-3">
                {day === formatDate(now) ? 'Hoje' : day}
              </span>
            </div>
          ) : null
        const text = message.parts.map(partText).filter(Boolean).join('\n')
        const content = (
          <div className="flex flex-col gap-1.5">
            {message.parts.map((part, partIndex) => (
              <CompactPart key={`${part.type}-${String(partIndex)}`} part={part} />
            ))}
          </div>
        )
        let body: ReactNode
        if (message.role === 'sistema') {
          body = (
            <SystemDivider icon={systemEventIcon(text)} className="pt-[18px] pb-1">
              {text} · {formatTime(new Date(message.createdAt))}
            </SystemDivider>
          )
        } else if (message.role === 'funcionario') {
          body = (
            <div className="pt-4">
              <Bubble side="left" tone="paper" at={message.createdAt}>
                {content}
              </Bubble>
            </div>
          )
        } else {
          const turn = message.turnId ? byId.get(message.turnId) : undefined
          const analyst = message.authorId ? analysts[message.authorId] : undefined
          const isAgent = message.role === 'agent'
          body = (
            <div className="flex flex-col items-end gap-1 pt-4">
              <span className="flex items-center gap-1.5 px-1 text-note font-semibold text-ink-2">
                {isAgent ? 'Nexo Assist' : (analyst?.name ?? 'Analista')}
                <span
                  className={cn(
                    'rounded-md px-1.5 py-px text-[11px] font-semibold',
                    isAgent
                      ? 'bg-primary-soft text-primary-text'
                      : 'bg-success-soft text-success-text',
                  )}
                >
                  {isAgent ? 'IA' : (analyst?.team ?? 'Suporte')}
                </span>
                {turn && (
                  <button
                    type="button"
                    aria-expanded={open === turn.id}
                    onClick={() => {
                      setOpen((current) => (current === turn.id ? null : turn.id))
                    }}
                    className="font-normal text-ink-3 underline-offset-2 hover:underline"
                  >
                    decisão
                  </button>
                )}
              </span>
              {turn && open !== null && open === turn.id ? (
                <DecisionPanel turn={turn} technical />
              ) : null}
              <Bubble side="right" tone={isAgent ? 'agent' : 'analyst'} at={message.createdAt} read>
                {content}
              </Bubble>
            </div>
          )
        }
        return (
          <div key={message.id}>
            {dayMarker}
            {body}
          </div>
        )
      })}
    </>
  )
}
