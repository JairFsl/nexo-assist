import type { MessageSource } from './db/schema'
import { partsOfType, type Draft, type MessagePart } from './parts'
import type { ConversationStore, StoredMessage } from './store'

export type ViewPart = Exclude<MessagePart, { type: 'draft' }> | { type: 'draft'; draft: Draft }

export interface ViewMessage {
  id: number
  role: StoredMessage['role']
  authorId: string | null
  source: MessageSource | null
  parts: ViewPart[]
  turnId: string | null
  createdAt: Date
}

/** Drafts referenced by the messages, by id. */
export async function loadDrafts(store: ConversationStore, messages: readonly StoredMessage[]) {
  const ids = messages.flatMap((message) =>
    partsOfType(message.parts, 'draft').map((part) => part.draftId),
  )
  const drafts = await store.drafts(ids)
  return new Map(drafts.map((draft) => [draft.id, draft]))
}

/** Stored messages as the screens show them, with each draft reference replaced by the draft itself. */
export async function toViewMessages(
  store: ConversationStore,
  messages: readonly StoredMessage[],
): Promise<ViewMessage[]> {
  const drafts = await loadDrafts(store, messages)
  return messages.map(({ id, role, authorId, source, parts, turnId, createdAt }) => ({
    id,
    role,
    authorId,
    source,
    turnId,
    createdAt,
    parts: parts.flatMap((part): ViewPart[] => {
      if (part.type !== 'draft') return [part]
      const draft = drafts.get(part.draftId)
      return draft ? [{ type: 'draft', draft }] : []
    }),
  }))
}
