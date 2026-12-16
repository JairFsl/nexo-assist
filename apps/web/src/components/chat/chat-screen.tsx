'use client'

import type { Draft, DraftEdit, Option, Step } from '@nexo/agent'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { TopBar } from '@/components/shell/top-bar'
import { Pill } from '@/components/ui/pill'
import { SystemDivider } from '@/components/ui/system-divider'
import type {
  ChatAction,
  ChatConversation,
  ChatEvent,
  ChatMessage,
  ChatTurn,
  ChatView,
} from '@/lib/chat'
import { readJson } from '@/lib/http'
import { readServerEvents } from '@/lib/sse'
import { systemEventIcon } from '@/lib/system-events'
import { useNow } from '@/lib/use-now'
import { AgentMessage, type AgentMessageActions } from './agent-message'
import { AgentTrail } from './agent-trail'
import { AgentBubble, AnalystBubble, UserBubble } from './bubbles'
import { Composer } from './composer'

interface Pending {
  userText: string | null
  steps: Step[]
  text: string
}

interface ChatScreenProps {
  initial: ChatView
  firstName: string
  analysts: Readonly<Record<string, { name: string; team: string }>>
  serverNow: string
}

const STATE_PILLS: Record<
  ChatConversation['state'],
  { tone: 'success' | 'warning' | 'primary'; label: string }
> = {
  agent: { tone: 'success', label: 'Assistente online' },
  aguardando_atendente: { tone: 'warning', label: 'Aguardando atendente' },
  com_analista: { tone: 'primary', label: 'Com um analista' },
  encerrada: { tone: 'primary', label: 'Conversa encerrada' },
}

const POLL_MS = 3000
const TYPING_PING_MS = 3000

const NETWORK_ERROR = 'Não consegui falar com o servidor. Verifique sua conexão e tente de novo.'

function withDrafts(messages: ChatMessage[], drafts: readonly Draft[]): ChatMessage[] {
  const byId = new Map(drafts.map((draft) => [draft.id, draft]))
  return messages.map((message) =>
    message.parts.some((part) => part.type === 'draft')
      ? {
          ...message,
          parts: message.parts.map((part) =>
            part.type === 'draft'
              ? { ...part, draft: byId.get(part.draft.id) ?? part.draft }
              : part,
          ),
        }
      : message,
  )
}

const indexTurns = (turns: readonly ChatTurn[]) =>
  Object.fromEntries(turns.map((turn) => [turn.id, turn]))

/** The employee chat: history, live agent replies over SSE and the structured actions (options, tickets, drafts). */
export function ChatScreen({ initial, firstName, analysts, serverNow }: ChatScreenProps) {
  const now = useNow(serverNow)
  const { messages: initialMessages, turns: initialTurns, ...initialConversation } = initial
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages)
  const [turns, setTurns] = useState<Record<string, ChatTurn>>(() => indexTurns(initialTurns))
  const [conversation, setConversation] = useState<ChatConversation>(initialConversation)
  const [pending, setPending] = useState<Pending | null>(null)
  const [error, setError] = useState<{
    message: string
    retry: ChatAction | null
    code?: string
  } | null>(null)
  const [draftText, setDraftText] = useState('')
  const scroller = useRef<HTMLDivElement>(null)
  const router = useRouter()
  const busy = pending !== null

  const applyView = useCallback(({ messages: next, turns: nextTurns, ...summary }: ChatView) => {
    setMessages(next)
    setTurns(indexTurns(nextTurns))
    setConversation(summary)
  }, [])

  const pollSeq = useRef(0)

  const resync = useCallback(async (): Promise<ChatView | null> => {
    const seq = ++pollSeq.current
    const response = await fetch('/api/chat', { cache: 'no-store' })
    if (response.status === 401) {
      router.push('/entrar')
      return null
    }
    const view = response.ok ? await readJson<ChatView>(response) : null
    if (!view || seq !== pollSeq.current) return null
    applyView(view)
    return view
  }, [applyView, router])

  const run = useCallback(
    async (action: ChatAction, userText: string | null = null): Promise<boolean> => {
      setError(null)
      setPending({ userText, steps: [], text: '' })
      pollSeq.current++
      let ok = false
      let settled = false
      try {
        const response = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(action),
        })
        if (response.status === 401) {
          router.push('/entrar')
          return false
        }
        if (!response.ok || !response.body) throw new Error(`HTTP ${String(response.status)}`)
        for await (const event of readServerEvents<ChatEvent>(response.body)) {
          if (event.type === 'step') {
            setPending(
              (current) => current && { ...current, steps: [...current.steps, event.step] },
            )
          } else if (event.type === 'text') {
            setPending((current) => current && { ...current, text: current.text + event.delta })
          } else if (event.type === 'result') {
            setMessages((current) => {
              const known = new Set(current.map((message) => message.id))
              const fresh = event.messages.filter((message) => !known.has(message.id))
              return withDrafts([...current, ...fresh], event.drafts)
            })
            setTurns((current) => ({ ...current, ...indexTurns(event.turns) }))
            setConversation(event.conversation)
            ok = settled = true
          } else if (event.type === 'view') {
            applyView(event.view)
            ok = settled = true
          } else {
            setError({ message: event.message, retry: null, code: event.code })
            settled = true
          }
        }
        if (!settled) throw new Error('stream ended without a result')
      } catch {
        const view = await resync().catch(() => null)
        const delivered =
          action.type === 'message' &&
          view?.messages.some(
            (message) =>
              message.role === 'funcionario' &&
              message.parts[0]?.type === 'text' &&
              message.parts[0].text === action.text.trim(),
          )
        if (delivered) ok = true
        else setError({ message: NETWORK_ERROR, retry: action })
      } finally {
        setPending(null)
      }
      return ok
    },
    [applyView, resync, router],
  )

  const send = useCallback(
    (text: string) => {
      setDraftText('')
      void run({ type: 'message', text }, text).then((ok) => {
        if (!ok) setDraftText((current) => current || text)
      })
    },
    [run],
  )

  const lastTyping = useRef(0)
  const signalTyping = useCallback(() => {
    const at = Date.now()
    if (at - lastTyping.current < TYPING_PING_MS) return
    lastTyping.current = at
    void fetch('/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ type: 'typing' } satisfies ChatAction),
    }).catch(() => undefined)
  }, [])

  const retry = useCallback(
    (action: ChatAction) => {
      if (action.type === 'message') {
        setDraftText('')
        send(action.text)
      } else {
        void run(action)
      }
    },
    [run, send],
  )

  const actions = useMemo<AgentMessageActions>(
    () => ({
      busy,
      now,
      chooseOption: (message: ChatMessage, option: Option) =>
        void run(
          { type: 'option', messageId: message.id, optionId: option.id },
          option.message ?? option.label,
        ),
      selectTicket: (message: ChatMessage, ticketId: string, title: string) =>
        void run({ type: 'select', messageId: message.id, ticketId }, `${ticketId} · ${title}`),
      confirmDraft: (draftId: number) => void run({ type: 'confirm', draftId }),
      cancelDraft: (draftId: number) => void run({ type: 'cancel', draftId }),
      editDraft: (draftId: number, { title, text }: DraftEdit) =>
        run({ type: 'edit', draftId, ...(title && { title }), ...(text && { text }) }),
    }),
    [busy, now, run],
  )

  const latestId = messages.at(-1)?.id
  const interactive = conversation.state === 'agent'
  const pendingDraftId = useMemo(() => {
    for (const message of messages.toReversed()) {
      for (const part of message.parts) {
        if (part.type === 'draft' && part.draft.status === 'pendente') return part.draft.id
      }
    }
    return null
  }, [messages])

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Enter' || !(event.metaKey || event.ctrlKey)) return
      if (event.target instanceof Element && event.target.closest('[data-draft-editing]')) return
      if (pendingDraftId === null || busy || !interactive) return
      event.preventDefault()
      actions.confirmDraft(pendingDraftId)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [actions, busy, interactive, pendingDraftId])

  useEffect(() => {
    if ((interactive && !conversation.busy) || busy || conversation.state === 'encerrada') return
    const timer = window.setInterval(() => {
      if (!document.hidden) void resync().catch(() => undefined)
    }, POLL_MS)
    return () => {
      window.clearInterval(timer)
    }
  }, [busy, conversation.busy, conversation.state, interactive, resync])

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' })
  }, [messages.length, pending?.steps.length, pending?.text, error])

  const pill = STATE_PILLS[conversation.state]

  const lastReply = messages.findLast((message) => message.role !== 'funcionario')
  const announcement =
    pending || !lastReply
      ? ''
      : lastReply.parts
          .flatMap((part) => (part.type === 'text' || part.type === 'notice' ? [part.text] : []))
          .join(' ')

  return (
    <>
      <TopBar page="Atendimento">
        <Pill tone={pill.tone}>{pill.label}</Pill>
      </TopBar>
      <main className="flex min-h-0 flex-1 flex-col">
        <h1 className="sr-only">Atendimento</h1>
        <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto">
          <p aria-live="polite" className="sr-only">
            {announcement}
          </p>
          <section
            aria-label="Histórico da conversa"
            className="mx-auto flex min-h-full w-full max-w-[856px] flex-col justify-end gap-5 px-6 pt-7 pb-1"
          >
            {messages.length === 0 && !pending && (
              <article className="flex flex-col gap-1.5">
                <AgentTrail steps={[]} />
                <AgentBubble>
                  <p>
                    Olá, {firstName}! Sou o Nexo Assist, do service desk de TI. Conte com suas
                    palavras o que está acontecendo ou do que você precisa.
                  </p>
                </AgentBubble>
              </article>
            )}
            {messages.map((message, index) => {
              const text = message.parts
                .flatMap((part) =>
                  part.type === 'text' || part.type === 'notice' ? [part.text] : [],
                )
                .join('\n')
              if (message.role === 'funcionario') {
                return <UserBubble key={message.id}>{text}</UserBubble>
              }
              if (message.role === 'sistema') {
                return (
                  <SystemDivider key={message.id} icon={systemEventIcon(text)}>
                    {text}
                  </SystemDivider>
                )
              }
              if (message.role === 'analista') {
                const author = message.authorId ? analysts[message.authorId] : undefined
                return (
                  <AnalystBubble
                    key={message.id}
                    team={
                      author
                        ? `${author.name} · ${author.team}`
                        : (conversation.handoff?.team ?? 'Analista')
                    }
                  >
                    {text}
                  </AnalystBubble>
                )
              }
              return (
                <AgentMessage
                  key={message.id}
                  message={message}
                  turn={message.turnId ? turns[message.turnId] : undefined}
                  reply={messages[index + 1]}
                  interactive={interactive && message.id === latestId}
                  actions={actions}
                />
              )
            })}
            {conversation.busy && !pending && interactive && (
              <article aria-label="Nexo Assist está respondendo" className="flex flex-col gap-1.5">
                <AgentTrail steps={[]} working />
              </article>
            )}
            {pending && (
              <>
                {pending.userText && <UserBubble>{pending.userText}</UserBubble>}
                {interactive && (
                  <article
                    aria-label="Nexo Assist está respondendo"
                    className="flex flex-col gap-1.5"
                  >
                    <AgentTrail steps={pending.steps} working />
                    {pending.text && (
                      <AgentBubble>
                        <p className="whitespace-pre-wrap">{pending.text}</p>
                      </AgentBubble>
                    )}
                  </article>
                )}
              </>
            )}
            {error && (
              <div
                role="alert"
                className="flex max-w-[600px] items-center gap-3 rounded-xl bg-danger-soft px-4 py-3 text-ui text-danger-text"
              >
                <span className="flex-1">{error.message}</span>
                {(error.code === 'limite_diario' || error.code === 'modelo_nao_configurado') &&
                  interactive && (
                    <button
                      type="button"
                      className="font-semibold underline underline-offset-2"
                      onClick={() => void run({ type: 'analyst' }, 'Quero falar com um analista')}
                    >
                      Falar com um analista
                    </button>
                  )}
                {error.retry && (
                  <button
                    type="button"
                    className="font-semibold underline underline-offset-2"
                    onClick={() => {
                      if (error.retry) retry(error.retry)
                    }}
                  >
                    Tentar novamente
                  </button>
                )}
              </div>
            )}
          </section>
        </div>
        <div className="mx-auto w-full max-w-[856px] px-6 pt-2.5 pb-[18px]">
          <Composer
            conversation={conversation}
            value={draftText}
            busy={busy}
            onChange={setDraftText}
            onTyping={signalTyping}
            onSend={send}
            onNewConversation={() => void run({ type: 'new_conversation' })}
            onRequestAnalyst={() => void run({ type: 'analyst' }, 'Quero falar com um analista')}
          />
        </div>
      </main>
    </>
  )
}
