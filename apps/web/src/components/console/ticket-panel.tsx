'use client'

import { firstName, formatDate, formatTime } from '@nexo/domain/format'
import { CATEGORY_LABELS, PRIORITY_LABELS, STATUS_LABELS } from '@nexo/domain/labels'
import { ArrowRightLeft, ArrowUpRight, ChevronRight, Headset, X } from 'lucide-react'
import { useState } from 'react'
import { IconButton } from '@/components/ui/icon-button'
import { StatusDot } from '@/components/ui/status-dot'
import type { ConsoleConversation } from '@/lib/console'
import { STATUS_TONES, toneText } from '@/lib/ticket-display'

type Tickets = Exclude<ConsoleConversation['tickets'], null | 'nao_carregados'>

const OTHERS_SHOWN = 4

const plural = (count: number, one: string, many: string) =>
  count === 0 ? `nenhum ${one}` : `${String(count)} ${count === 1 ? one : many}`

interface TicketPanelProps {
  conversation: ConsoleConversation
  analystName: string | null
  onClose: () => void
}

/** "Chamados de {nome}": tickets of this conversation with their last event, then the employee's other tickets. */
export function TicketPanel({ conversation, analystName, onClose }: TicketPanelProps) {
  const [showAll, setShowAll] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const { item, tickets } = conversation
  const first = firstName(item.name)
  const all: Tickets = Array.isArray(tickets) ? tickets : []
  const inConversation = new Set([
    ...item.ticketIds,
    ...conversation.messages.flatMap((message) =>
      message.parts.flatMap((part) => {
        if (part.type === 'ticket') return [part.ticket.id]
        if (part.type === 'draft' && part.draft.payload.kind !== 'create')
          return [part.draft.payload.ticketId]
        return []
      }),
    ),
  ])
  const current = all.filter((ticket) => inConversation.has(ticket.id))
  const others = all.filter((ticket) => !inConversation.has(ticket.id))
  const open = all.filter((ticket) => ticket.status !== 'resolvido').length
  const shown = showAll ? others : others.slice(0, OTHERS_SHOWN)

  return (
    <aside
      aria-label={`Chamados de ${first}`}
      className="flex w-[340px] shrink-0 flex-col border-l border-rule bg-paper"
    >
      <header className="flex h-16 shrink-0 items-center gap-2 border-b border-rule pr-3.5 pl-5">
        <div className="flex flex-1 flex-col gap-0.5">
          <h2 className="text-title font-semibold text-ink">Chamados de {first}</h2>
          <p className="text-label text-ink-3">
            {!Array.isArray(tickets)
              ? 'Sistema de chamados indisponível'
              : `${plural(open, 'aberto', 'abertos')} · ${plural(all.length - open, 'encerrado', 'encerrados')}`}
          </p>
        </div>
        <IconButton icon={X} label="Fechar painel" onClick={onClose} />
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-8 overflow-y-auto px-5 pt-6 pb-5">
        {item.handoff && (
          <section className="flex flex-col gap-2">
            <h3 className="text-label font-semibold text-ink-3">
              Resumo da transferência · {formatTime(new Date(item.handoff.requestedAt))}
            </h3>
            <p className="rounded-xl border border-rule px-4 py-3 text-ui leading-normal whitespace-pre-wrap text-ink-2">
              {item.handoff.summary}
            </p>
          </section>
        )}
        {current.length > 0 && (
          <section className="flex flex-col gap-3">
            <h3 className="text-label font-semibold text-ink-3">Desta conversa</h3>
            {current.map((ticket) => {
              const assumed = item.state === 'com_analista'
              const tone = assumed ? 'primary' : STATUS_TONES[ticket.status]
              return (
                <article key={ticket.id} className="flex flex-col gap-3.5 rounded-xl bg-desk p-4">
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center text-label">
                      <span className="flex-1 font-medium text-ink-3">{ticket.id}</span>
                      <span
                        className={`inline-flex items-center gap-1.5 font-semibold ${toneText(tone)}`}
                      >
                        <StatusDot tone={tone} size={7} />
                        {assumed ? 'Em atendimento' : STATUS_LABELS[ticket.status]}
                      </span>
                    </div>
                    <p className="text-title leading-[1.3] font-semibold text-ink">
                      {ticket.title}
                    </p>
                    <p className="text-ui text-ink-3">
                      {CATEGORY_LABELS[ticket.category]} · prioridade{' '}
                      {PRIORITY_LABELS[ticket.priority].toLowerCase()}
                    </p>
                  </div>
                  <p className="flex items-center gap-2 border-t border-rule pt-3 text-ui text-ink-2">
                    {assumed ? (
                      <Headset size={15} aria-hidden="true" className="text-ink-3" />
                    ) : (
                      <ArrowRightLeft size={15} aria-hidden="true" className="text-ink-3" />
                    )}
                    <span className="flex-1">
                      {assumed
                        ? `Assumido por ${analystName ?? 'um analista'}`
                        : 'Transferido para um analista'}
                    </span>
                    {item.handoff && (
                      <span className="text-label text-ink-3">
                        {formatTime(new Date(item.handoff.requestedAt))}
                      </span>
                    )}
                  </p>
                </article>
              )
            })}
          </section>
        )}
        <section className="flex flex-col gap-1">
          <h3 className="text-label font-semibold text-ink-3">
            {current.length ? 'Outros chamados' : 'Chamados'}
          </h3>
          {shown.length === 0 && <p className="py-3 text-ui text-ink-3">Nenhum outro chamado.</p>}
          <ul>
            {shown.map((ticket, index) => {
              const expanded = openId === ticket.id
              const detailsId = `ticket-${ticket.id}`
              return (
                <li
                  key={ticket.id}
                  className={index < shown.length - 1 ? 'border-b border-rule' : undefined}
                >
                  <button
                    type="button"
                    aria-expanded={expanded}
                    aria-controls={detailsId}
                    onClick={() => {
                      setOpenId(expanded ? null : ticket.id)
                    }}
                    className="flex w-full items-center gap-3 rounded-md py-3 text-left focus-visible:outline-2 focus-visible:outline-cta"
                  >
                    <StatusDot
                      tone={
                        ticket.status === 'resolvido' ? 'neutral-soft' : STATUS_TONES[ticket.status]
                      }
                      size={7}
                    />
                    <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
                      <span className="truncate text-body font-medium text-ink">
                        {ticket.title}
                      </span>
                      <span className="text-label text-ink-3">
                        {ticket.id} ·{' '}
                        {ticket.status === 'resolvido' && ticket.resolvedAt
                          ? `Resolvido em ${formatDate(new Date(ticket.resolvedAt))}`
                          : STATUS_LABELS[ticket.status]}
                      </span>
                    </span>
                    <ChevronRight
                      size={16}
                      aria-hidden="true"
                      className={`text-ink-3 transition-transform ${expanded ? 'rotate-90' : ''}`}
                    />
                  </button>
                  {expanded && (
                    <div id={detailsId} className="flex flex-col gap-1.5 pb-3 pl-[19px] text-ui">
                      <p className="leading-normal text-ink-2">{ticket.description}</p>
                      <p className="text-label text-ink-3">
                        {CATEGORY_LABELS[ticket.category]} · prioridade{' '}
                        {PRIORITY_LABELS[ticket.priority].toLowerCase()} · aberto em{' '}
                        {formatDate(new Date(ticket.createdAt))} · atualizado em{' '}
                        {formatDate(new Date(ticket.updatedAt))}
                      </p>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      </div>
      {others.length > OTHERS_SHOWN && (
        <footer className="border-t border-rule px-4 pt-3 pb-4">
          <button
            type="button"
            onClick={() => {
              setShowAll((current) => !current)
            }}
            className="flex h-9 w-full items-center justify-center gap-[7px] rounded-lg text-ui font-medium text-ink-2 shadow-control outline -outline-offset-1 outline-stroke hover:bg-desk"
          >
            {showAll ? 'Mostrar menos' : `Ver todos os chamados de ${first}`}
            <ArrowUpRight size={14} aria-hidden="true" className="text-ink-3" />
          </button>
        </footer>
      )}
    </aside>
  )
}
