'use client'

import { ArrowUp } from 'lucide-react'
import { useRef, type SubmitEvent } from 'react'
import { Button } from '@/components/ui/button'
import type { ChatConversation } from '@/lib/chat'

interface ComposerProps {
  conversation: ChatConversation
  value: string
  busy: boolean
  onChange: (value: string) => void
  onTyping: () => void
  onSend: (text: string) => void
  onNewConversation: () => void
  onRequestAnalyst: () => void
}

/** Message input with the per-conversation counter; blocked with the next steps when the limit is reached. */
export function Composer({
  conversation,
  value,
  busy,
  onChange,
  onTyping,
  onSend,
  onNewConversation,
  onRequestAnalyst,
}: ComposerProps) {
  const input = useRef<HTMLInputElement>(null)
  const withAnalyst =
    conversation.state === 'aguardando_atendente' || conversation.state === 'com_analista'
  const closed = conversation.state === 'encerrada'
  const blocked = closed || (conversation.limitReached && !withAnalyst)

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = value.trim()
    if (!text || busy) return
    onSend(text)
    input.current?.focus()
  }

  if (blocked) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-rule bg-desk px-4 py-4 text-center">
        <p role="status" className="text-body font-semibold text-ink">
          {closed ? 'Esta conversa foi encerrada.' : 'Limite atingido, inicie uma nova sessão!'}
        </p>
        <div className="flex gap-1.5">
          <Button onClick={onNewConversation} loading={busy}>
            Nova conversa
          </Button>
          {!closed && (
            <Button variant="secondary" disabled={busy} onClick={onRequestAnalyst}>
              Falar com um analista
            </Button>
          )}
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-1.5">
      <div className="flex h-12 items-center gap-2 rounded-xl bg-paper pr-1.5 pl-4 outline -outline-offset-1 outline-stroke focus-within:outline-2 focus-within:outline-cta">
        <input
          ref={input}
          value={value}
          onChange={(event) => {
            onChange(event.target.value)
            onTyping()
          }}
          maxLength={2000}
          aria-label="Mensagem"
          placeholder={withAnalyst ? 'Escreva para o analista…' : 'Escreva para o Nexo…'}
          className="min-w-0 flex-1 bg-transparent text-body text-ink outline-none placeholder:text-ink-3"
        />
        <Button
          type="submit"
          leadingIcon={ArrowUp}
          iconSize={14}
          disabled={busy || !value.trim()}
          className="rounded-md px-3"
        >
          Enviar
        </Button>
      </div>
      <p className="text-right text-label text-ink-3">
        {withAnalyst
          ? 'A conversa está com um analista; o Nexo Assist está pausado.'
          : `${String(conversation.messageCount)}/${String(conversation.messageLimit)} mensagens nesta sessão`}
      </p>
    </form>
  )
}
