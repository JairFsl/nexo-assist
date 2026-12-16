'use client'

import { CheckCheck, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Avatar } from '@/components/ui/avatar'
import { CountBadge } from '@/components/ui/count-badge'
import { FilterChip } from '@/components/ui/filter-chip'
import { Pill } from '@/components/ui/pill'
import { StatusDot } from '@/components/ui/status-dot'
import { cn } from '@/lib/cn'
import type { ConsoleItem } from '@/lib/console'
import {
  byUrgency,
  INBOX_FILTERS,
  inboxTime,
  itemStatus,
  matchesFilter,
  type InboxFilter,
  type SignedAnalyst,
} from '@/lib/console-display'
import { toneText } from '@/lib/ticket-display'

interface InboxProps {
  filter: InboxFilter
  onFilter: (filter: InboxFilter) => void
  items: readonly ConsoleItem[]
  selectedId: string | null
  analyst: SignedAnalyst
  now: Date
  onSelect: (conversationId: string) => void
}

/** Conversation list with search (name or ticket), filters with counts and a status line per conversation. */
export function Inbox({ filter, onFilter, items, selectedId, analyst, now, onSelect }: InboxProps) {
  const [query, setQuery] = useState('')
  const term = query.trim().toLowerCase()
  const searched = useMemo(
    () =>
      byUrgency(items).filter(
        (item) =>
          !term ||
          item.name.toLowerCase().includes(term) ||
          item.ticketIds.some((id) => id.toLowerCase().includes(term)),
      ),
    [items, term],
  )
  const visible = searched.filter((item) => matchesFilter(item, filter, analyst))

  return (
    <section
      aria-label="Conversas"
      className="flex w-[380px] shrink-0 flex-col border-r border-rule"
    >
      <div className="flex flex-col gap-3 px-4 pt-4 pb-2.5">
        <div className="flex items-center gap-2">
          <h1 className="flex-1 text-[20px] font-bold tracking-[-0.3px] text-ink">Conversas</h1>
          <Pill tone="success">Disponível</Pill>
        </div>
        <label className="flex h-9 items-center gap-2.5 rounded-full bg-desk px-3 text-ui focus-within:outline-2 focus-within:outline-cta">
          <Search size={15} aria-hidden="true" className="text-ink-3" />
          <span className="sr-only">Pesquisar</span>
          <input
            id="console-search"
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
            }}
            placeholder="Pesquisar conversa ou chamado"
            className="min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-ink-3"
          />
        </label>
        <div role="group" aria-label="Filtros" className="flex gap-1">
          {INBOX_FILTERS.map(({ id, label }) => (
            <FilterChip
              key={id}
              label={label}
              active={filter === id}
              count={
                id === 'todas'
                  ? undefined
                  : searched.filter((item) => matchesFilter(item, id, analyst)).length
              }
              onClick={() => {
                onFilter(id)
              }}
            />
          ))}
        </div>
      </div>
      <ul className="flex min-h-0 flex-1 flex-col overflow-y-auto px-2">
        {visible.length === 0 && (
          <li className="px-3 py-8 text-center text-ui text-ink-3">Nenhuma conversa aqui.</li>
        )}
        {visible.map((item) => {
          const status = itemStatus(item, now)
          const selected = item.conversationId === selectedId
          const fromAgent = item.preview?.role === 'agent'
          return (
            <li key={item.conversationId}>
              <button
                type="button"
                aria-current={selected ? 'true' : undefined}
                onClick={() => {
                  onSelect(item.conversationId)
                }}
                className={cn(
                  'flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-cta',
                  selected ? 'bg-desk' : 'hover:bg-desk/60',
                )}
              >
                <Avatar
                  name={item.name}
                  size="xl"
                  tone={item.tone}
                  online={item.online}
                  ringClassName={selected ? 'ring-desk' : 'ring-paper'}
                />
                <span className="flex min-w-0 flex-1 flex-col gap-[3px] border-b border-rule pb-2.5">
                  <span className="flex items-center gap-2">
                    <span
                      className={cn(
                        'min-w-0 flex-1 truncate text-title text-ink',
                        status.strong ? 'font-semibold' : 'font-medium',
                      )}
                    >
                      {item.name}
                    </span>
                    {item.preview && (
                      <span
                        className={cn(
                          'text-label',
                          status.strong || item.unread > 0
                            ? 'font-semibold text-cta'
                            : 'text-ink-3',
                        )}
                      >
                        {inboxTime(item.preview.at, now)}
                      </span>
                    )}
                  </span>
                  <span className="flex items-center gap-1.5 text-ui text-ink-3">
                    {item.typing ? (
                      <span className="flex-1 text-success-text italic">digitando…</span>
                    ) : (
                      <>
                        {fromAgent && (
                          <CheckCheck
                            size={15}
                            aria-hidden="true"
                            className="shrink-0 text-primary"
                          />
                        )}
                        <span className="min-w-0 flex-1 truncate">
                          {fromAgent ? 'Nexo: ' : ''}
                          {item.preview?.text ?? 'Sem mensagens'}
                        </span>
                      </>
                    )}
                    {item.unread > 0 && (
                      <CountBadge
                        count={item.unread}
                        label={`${String(item.unread)} sem resposta`}
                      />
                    )}
                  </span>
                  <span
                    className={cn(
                      'inline-flex items-center gap-[5px] text-caption font-medium',
                      status.strong ? toneText(status.tone) : 'text-ink-3',
                    )}
                  >
                    <StatusDot tone={status.tone} />
                    {status.text}
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
