import type {
  AgentTurn,
  Draft,
  ConversationSummary,
  ConversationView,
  Step,
  ViewMessage,
} from '@nexo/agent'

export type Wire<T> = T extends Date
  ? string
  : T extends readonly (infer Item)[]
    ? Wire<Item>[]
    : T extends object
      ? { [Key in keyof T]: Wire<T[Key]> }
      : T

export type ChatMessage = Wire<ViewMessage>
export type ChatTurn = Wire<AgentTurn>
export type ChatConversation = Wire<ConversationSummary>
export type ChatView = Wire<ConversationView>
export type ChatPart = ChatMessage['parts'][number]

export type ChatAction =
  | { type: 'message'; text: string }
  | { type: 'option'; messageId: number; optionId: string }
  | { type: 'select'; messageId: number; ticketId: string }
  | { type: 'confirm'; draftId: number }
  | { type: 'cancel'; draftId: number }
  | { type: 'edit'; draftId: number; title?: string; text?: string }
  | { type: 'analyst' }
  | { type: 'typing' }
  | { type: 'new_conversation' }

export type ChatEvent =
  | { type: 'step'; step: Step }
  | { type: 'text'; delta: string }
  | {
      type: 'result'
      messages: ChatMessage[]
      turns: ChatTurn[]
      conversation: ChatConversation
      drafts: Draft[]
    }
  | { type: 'view'; view: ChatView }
  | { type: 'error'; code: string; message: string }

/** Plain-JSON copy of a server value as the browser receives it (dates become ISO strings). */
export function toWire<T>(value: T): Wire<T> {
  return JSON.parse(JSON.stringify(value)) as Wire<T>
}
