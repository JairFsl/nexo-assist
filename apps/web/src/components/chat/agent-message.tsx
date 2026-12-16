import type { DraftEdit, Option } from '@nexo/agent'
import { AlertTriangle, Info } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'
import type { ChatMessage, ChatPart, ChatTurn } from '@/lib/chat'
import { cn } from '@/lib/cn'
import { AgentTrail } from './agent-trail'
import { AgentBubble } from './bubbles'
import { DecisionPanel } from './decision-panel'
import { DraftCard } from './draft-card'
import { QuickOptions } from './quick-options'
import { TicketCard } from './ticket-card'
import { TicketChoice } from './ticket-choice'

export interface AgentMessageActions {
  busy: boolean
  now: Date
  chooseOption: (message: ChatMessage, option: Option) => void
  selectTicket: (message: ChatMessage, ticketId: string, title: string) => void
  confirmDraft: (draftId: number) => void
  cancelDraft: (draftId: number) => void
  editDraft: (draftId: number, edit: DraftEdit) => Promise<boolean>
}

interface AgentMessageProps {
  message: ChatMessage
  turn: ChatTurn | undefined
  reply: ChatMessage | undefined
  interactive: boolean
  actions: AgentMessageActions
}

function Notice({ tone, children }: { tone: 'info' | 'error'; children: ReactNode }) {
  const Icon = tone === 'error' ? AlertTriangle : Info
  return (
    <p
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'flex max-w-[600px] items-start gap-2 rounded-xl px-4 py-3 text-ui leading-normal',
        tone === 'error' ? 'bg-danger-soft text-danger-text' : 'bg-desk text-ink-2',
      )}
    >
      <Icon size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
      {children}
    </p>
  )
}

const replyText = (reply: ChatMessage | undefined) =>
  reply?.parts[0]?.type === 'text' ? reply.parts[0].text : null

/** One agent reply: action trail, then its parts in order (text with options, cards, lists, drafts, notices). */
export function AgentMessage({ message, turn, reply, interactive, actions }: AgentMessageProps) {
  const [expanded, setExpanded] = useState(false)
  const panelId = useId()
  const answered = replyText(reply)
  const disabled = !interactive || actions.busy
  const blocks: ReactNode[] = []
  let bubble: ReactNode[] = []
  const flush = () => {
    if (bubble.length)
      blocks.push(<AgentBubble key={`bubble-${String(blocks.length)}`}>{bubble}</AgentBubble>)
    bubble = []
  }

  message.parts.forEach((part: ChatPart, index) => {
    const key = `${part.type}-${String(index)}`
    if (part.type === 'text') {
      bubble.push(
        <p key={key} className="whitespace-pre-wrap">
          {part.text}
        </p>,
      )
      return
    }
    if (part.type === 'options') {
      const chosen = part.options.find((option) => (option.message ?? option.label) === answered)
      bubble.push(
        <QuickOptions
          key={key}
          question={part.question}
          options={part.options}
          chosen={chosen?.id ?? null}
          disabled={disabled}
          onChoose={(option) => {
            actions.chooseOption(message, option)
          }}
        />,
      )
      return
    }
    flush()
    if (part.type === 'ticket') {
      blocks.push(<TicketCard key={key} ticket={part.ticket} now={actions.now} />)
    } else if (part.type === 'ticket_choice') {
      blocks.push(
        <TicketChoice
          key={key}
          tickets={part.tickets}
          chosen={part.tickets.find((ticket) => answered?.startsWith(`${ticket.id} `))?.id ?? null}
          disabled={disabled}
          onChoose={(ticketId) => {
            const ticket = part.tickets.find((candidate) => candidate.id === ticketId)
            actions.selectTicket(message, ticketId, ticket?.title ?? '')
          }}
        />,
      )
    } else if (part.type === 'draft') {
      blocks.push(
        <DraftCard
          key={key}
          draft={part.draft}
          active={interactive && part.draft.status === 'pendente'}
          busy={actions.busy}
          now={actions.now}
          onConfirm={() => {
            actions.confirmDraft(part.draft.id)
          }}
          onCancel={() => {
            actions.cancelDraft(part.draft.id)
          }}
          onEdit={(edit) => actions.editDraft(part.draft.id, edit)}
        />,
      )
    } else {
      blocks.push(
        <Notice key={key} tone={part.tone}>
          {part.text}
        </Notice>,
      )
    }
  })
  flush()

  return (
    <article aria-label="Resposta do Nexo Assist" className="flex flex-col gap-1.5">
      {turn ? (
        <AgentTrail
          steps={turn.steps}
          expanded={expanded}
          controls={panelId}
          onToggle={() => {
            setExpanded((current) => !current)
          }}
        />
      ) : (
        <AgentTrail steps={[]} />
      )}
      {turn && expanded && <DecisionPanel id={panelId} turn={turn} />}
      {blocks}
    </article>
  )
}
