import type { AnalystConversation, InboxItem } from '@nexo/agent'
import type { AvatarTone } from './avatar'
import type { Wire } from './chat'

export interface PersonInfo {
  name: string
  department: string
  tone: AvatarTone
}

export type ConsoleItem = Wire<InboxItem> & PersonInfo
export type ConsoleConversation = Wire<Omit<AnalystConversation, 'item'>> & { item: ConsoleItem }

export interface ConsoleSnapshot {
  inbox: ConsoleItem[]
  selected: ConsoleConversation | null
  analysts: Record<string, { name: string; team: string }>
}

export type ConsoleAction =
  | { type: 'assume'; conversationId: string }
  | { type: 'give_back'; conversationId: string }
  | { type: 'close'; conversationId: string }
  | { type: 'reply'; conversationId: string; text: string }
