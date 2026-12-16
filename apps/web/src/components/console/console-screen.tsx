'use client'

import { firstName, formatTime } from '@nexo/domain/format'
import {
  Bot,
  CircleCheckBig,
  EllipsisVertical,
  Hand,
  Headset,
  Search,
  SendHorizontal,
  X,
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState, type SubmitEvent } from 'react'
import { PENDING_EVENT, type InboxFilter, type SignedAnalyst } from '@/lib/console-display'
import { readJson } from '@/lib/http'
import { useNow } from '@/lib/use-now'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { Pill } from '@/components/ui/pill'
import type { ConsoleAction, ConsoleConversation, ConsoleSnapshot } from '@/lib/console'
import { ConsoleMessages } from './console-messages'
import { Inbox } from './inbox'
import { TicketPanel } from './ticket-panel'

const POLL_MS = 3000
const ERROR_MS = 6000

const MODES = {
  agent: { tone: 'success', label: 'Com o agent', icon: Bot },
  aguardando_atendente: { tone: 'warning', label: 'Aguardando atendente', icon: Bot },
  com_analista: { tone: 'primary', label: 'Em atendimento', icon: Headset },
  encerrada: { tone: 'primary', label: 'Encerrada', icon: X },
} as const

interface ConsoleScreenProps {
  initial: ConsoleSnapshot
  analyst: SignedAnalyst
  serverNow: string
}

function Conversation({
  conversation,
  analysts,
  analystId,
  busy,
  now,
  onAction,
}: {
  conversation: ConsoleConversation
  analysts: ConsoleSnapshot['analysts']
  analystId: string
  busy: boolean
  now: Date
  onAction: (action: ConsoleAction) => Promise<boolean>
}) {
  const [panelOpen, setPanelOpen] = useState(true)
  const [text, setText] = useState('')
  const scroller = useRef<HTMLDivElement>(null)
  const { item } = conversation
  const first = firstName(item.name)
  const mode = MODES[item.state]
  const mine = item.state === 'com_analista' && item.analystId === analystId
  const owner = item.analystId ? (analysts[item.analystId]?.name ?? null) : null
  const id = item.conversationId
  const respondBy = item.handoff?.respondBy ? new Date(item.handoff.respondBy) : null

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight })
  }, [conversation.messages.length])

  async function send(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const message = text.trim()
    if (!message) return
    if (await onAction({ type: 'reply', conversationId: id, text: message })) setText('')
  }

  return (
    <>
      <section
        aria-label={`Conversa com ${item.name}`}
        className="flex min-w-0 flex-1 flex-col bg-canvas"
      >
        <header className="flex h-16 shrink-0 items-center gap-3 border-b border-rule bg-paper pr-4 pl-5">
          <Avatar name={item.name} size="lg" tone={item.tone} />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <h2 className="truncate text-title font-semibold text-ink">{item.name}</h2>
            <p className="truncate text-label text-ink-3">
              {[item.online ? 'online' : 'offline', item.department, ...item.ticketIds]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
          {mine ? (
            <>
              <Button
                variant="secondary"
                leadingIcon={Bot}
                disabled={busy}
                onClick={() => void onAction({ type: 'give_back', conversationId: id })}
              >
                Devolver ao agent
              </Button>
              <Button
                variant="danger"
                leadingIcon={CircleCheckBig}
                disabled={busy}
                onClick={() => void onAction({ type: 'close', conversationId: id })}
              >
                Encerrar atendimento
              </Button>
            </>
          ) : (
            <Pill tone={mode.tone} icon={mode.icon}>
              {mode.label}
            </Pill>
          )}
          {!mine && (
            <IconButton
              icon={Search}
              label="Pesquisar conversas"
              onClick={() => {
                document.getElementById('console-search')?.focus()
              }}
            />
          )}
          {(!mine || !panelOpen) && (
            <IconButton
              icon={EllipsisVertical}
              label={panelOpen ? `Esconder chamados de ${first}` : `Mostrar chamados de ${first}`}
              aria-expanded={panelOpen}
              onClick={() => {
                setPanelOpen((open) => !open)
              }}
            />
          )}
        </header>
        <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto">
          <div className="flex min-h-full flex-col justify-end px-10 pt-5 pb-4">
            <ConsoleMessages
              messages={conversation.messages}
              turns={conversation.turns}
              analysts={analysts}
              now={now}
            />
          </div>
        </div>
        <footer className="flex flex-col gap-2.5 border-t border-rule bg-paper px-5 pt-3 pb-3.5">
          {item.state === 'aguardando_atendente' && (
            <>
              <div className="flex items-center gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-warning-soft text-warning-text">
                  <Hand size={17} aria-hidden="true" />
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <p className="text-body font-semibold text-ink">{first} espera um atendente</p>
                  <p className="text-label text-ink-3">
                    Agent pausado
                    {respondBy ? ` · até ${formatTime(respondBy)}` : ''}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  leadingIcon={Bot}
                  disabled={busy}
                  onClick={() => void onAction({ type: 'give_back', conversationId: id })}
                >
                  Devolver ao agent
                </Button>
                <Button
                  leadingIcon={Headset}
                  iconSize={16}
                  loading={busy}
                  onClick={() => void onAction({ type: 'assume', conversationId: id })}
                >
                  Assumir atendimento
                </Button>
              </div>
              <div
                aria-hidden="true"
                className="flex h-11 items-center rounded-xl bg-desk px-3.5 text-body text-ink-3 opacity-55"
              >
                Assuma o atendimento para responder
              </div>
            </>
          )}
          {mine && (
            <form onSubmit={(event) => void send(event)} className="flex items-center gap-3">
              <input
                value={text}
                onChange={(event) => {
                  setText(event.target.value)
                }}
                maxLength={4000}
                aria-label={`Mensagem para ${first}`}
                placeholder={`Escreva para ${first}…`}
                className="h-11 min-w-0 flex-1 rounded-xl bg-desk px-3.5 text-body text-ink outline-none placeholder:text-ink-3 focus-visible:outline-2 focus-visible:outline-cta"
              />
              <button
                type="submit"
                aria-label="Enviar"
                disabled={busy || !text.trim()}
                className="flex size-11 shrink-0 items-center justify-center rounded-full bg-cta text-white disabled:opacity-55"
              >
                <SendHorizontal size={18} aria-hidden="true" />
              </button>
            </form>
          )}
          {item.state === 'com_analista' && !mine && (
            <p className="py-2 text-ui text-ink-3">
              Em atendimento com {owner ?? 'outro analista'}.
            </p>
          )}
          {item.state === 'agent' && (
            <p className="py-2 text-ui text-ink-3">O Nexo Assist está atendendo esta conversa.</p>
          )}
          {item.state === 'encerrada' && (
            <p className="py-2 text-ui text-ink-3">Atendimento encerrado.</p>
          )}
        </footer>
      </section>
      {panelOpen && (
        <TicketPanel
          conversation={conversation}
          analystName={owner}
          onClose={() => {
            setPanelOpen(false)
          }}
        />
      )}
    </>
  )
}

const keepTickets = (next: ConsoleSnapshot, previous: ConsoleSnapshot): ConsoleSnapshot => {
  const { selected } = next
  if (selected?.tickets !== 'nao_carregados') return next
  const kept =
    previous.selected?.item.conversationId === selected.item.conversationId
      ? previous.selected.tickets
      : null
  return { ...next, selected: { ...selected, tickets: kept } }
}

/** Analyst console: inbox, the selected conversation with take-over controls, and the employee's tickets. */
export function ConsoleScreen({ initial, analyst, serverNow }: ConsoleScreenProps) {
  const now = useNow(serverNow)
  const analystId = analyst.id
  const router = useRouter()
  const [snapshot, setSnapshot] = useState(initial)
  const [selectedId, setSelectedId] = useState(initial.selected?.item.conversationId ?? null)
  const [filter, setFilter] = useState<InboxFilter>('para_voce')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [offline, setOffline] = useState(false)
  const seq = useRef(0)
  const failures = useRef(0)

  const load = useCallback(
    async (
      id: string | null,
      { poll = false, init }: { poll?: boolean; init?: RequestInit } = {},
    ) => {
      const request = ++seq.current
      const query = new URLSearchParams()
      if (id) query.set('c', id)
      if (poll) query.set('t', '0')
      const response = await fetch(`/api/console?${query.toString()}`, {
        cache: 'no-store',
        ...init,
      })
      if (response.status === 401) {
        router.push('/entrar')
        return false
      }
      const next = response.ok
        ? await readJson<ConsoleSnapshot & { error?: string | null }>(response)
        : null
      if (!next) throw new Error(`HTTP ${String(response.status)}`)
      if (request !== seq.current) return false
      setSnapshot((previous) => keepTickets(next, previous))
      failures.current = 0
      setOffline(false)
      if (next.error) setError(next.error)
      return !next.error
    },
    [router],
  )

  useEffect(() => {
    if (busy) return
    let timer = 0
    let stopped = false
    const tick = async () => {
      if (!document.hidden) {
        await load(selectedId, { poll: true }).catch(() => {
          failures.current++
          if (failures.current >= 2) setOffline(true)
        })
      }
      if (!stopped) timer = window.setTimeout(() => void tick(), POLL_MS)
    }
    timer = window.setTimeout(() => void tick(), POLL_MS)
    return () => {
      stopped = true
      window.clearTimeout(timer)
    }
  }, [busy, load, selectedId])

  useEffect(() => {
    if (!error) return
    const timer = window.setTimeout(() => {
      setError(null)
    }, ERROR_MS)
    return () => {
      window.clearTimeout(timer)
    }
  }, [error])

  const act = useCallback(
    async (action: ConsoleAction) => {
      setBusy(true)
      setError(null)
      try {
        const ok = await load(action.conversationId, {
          init: {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(action),
          },
        })
        if (ok && action.type === 'assume') setFilter('minhas')
        if (ok && (action.type === 'give_back' || action.type === 'close')) setFilter('todas')
        return ok
      } catch {
        setError('Não consegui falar com o servidor. Tente de novo.')
        return false
      } finally {
        setBusy(false)
      }
    },
    [load],
  )

  const select = (id: string) => {
    setSelectedId(id)
    setError(null)
    void load(id).catch(() => {
      setError('Não consegui abrir a conversa.')
    })
  }

  const selected = snapshot.selected?.item.conversationId === selectedId ? snapshot.selected : null
  const waiting = snapshot.inbox.filter((item) => item.state === 'aguardando_atendente').length

  useEffect(() => {
    window.dispatchEvent(new CustomEvent(PENDING_EVENT, { detail: waiting }))
  }, [waiting])

  return (
    <main className="flex min-w-0 flex-1">
      <Inbox
        filter={filter}
        onFilter={setFilter}
        items={snapshot.inbox}
        selectedId={selectedId}
        analyst={analyst}
        now={now}
        onSelect={select}
      />
      {selected ? (
        <Conversation
          key={selected.item.conversationId}
          conversation={selected}
          analysts={snapshot.analysts}
          analystId={analystId}
          busy={busy}
          now={now}
          onAction={act}
        />
      ) : (
        <section
          aria-busy={selectedId !== null}
          className="flex flex-1 items-center justify-center bg-canvas text-ui text-ink-3"
        >
          {selectedId ? 'Abrindo conversa…' : 'Escolha uma conversa para ver o histórico.'}
        </section>
      )}
      {offline && (
        <p
          role="status"
          className="fixed top-4 left-1/2 -translate-x-1/2 rounded-xl bg-warning-soft px-4 py-2 text-ui text-warning-text shadow-raised"
        >
          Sem conexão com o servidor; tentando de novo…
        </p>
      )}
      {error && (
        <div
          role="alert"
          className="fixed bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-3 rounded-xl bg-danger-soft px-4 py-3 text-ui text-danger-text shadow-raised"
        >
          <span>{error}</span>
          <button
            type="button"
            aria-label="Fechar aviso"
            onClick={() => {
              setError(null)
            }}
            className="rounded-md p-0.5 hover:bg-danger/10"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      )}
    </main>
  )
}
