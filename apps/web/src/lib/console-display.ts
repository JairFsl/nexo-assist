import { formatDate, formatDeadline, formatTime } from '@nexo/domain/format'
import type { StatusTone } from '@/components/ui/status-dot'
import type { ConsoleItem } from './console'

/** Window event the console fires with the number of conversations waiting for an analyst. */
export const PENDING_EVENT = 'nexo:pending-conversations'

export type InboxFilter = 'todas' | 'para_voce' | 'com_agent' | 'minhas'

export const INBOX_FILTERS: readonly { id: InboxFilter; label: string }[] = [
  { id: 'todas', label: 'Todas' },
  { id: 'para_voce', label: 'Para você' },
  { id: 'com_agent', label: 'Com o agent' },
  { id: 'minhas', label: 'Minhas' },
]

export interface SignedAnalyst {
  id: string
  team: string
}

/** Whether a conversation belongs in an inbox filter for the signed-in analyst (N2 also covers the N1 queue). */
export function matchesFilter(
  item: ConsoleItem,
  filter: InboxFilter,
  analyst: SignedAnalyst,
): boolean {
  if (filter === 'para_voce')
    return (
      item.state === 'aguardando_atendente' &&
      (analyst.team === 'Suporte N2' || item.handoff?.team === analyst.team)
    )
  if (filter === 'com_agent') return item.state === 'agent'
  if (filter === 'minhas') return item.state === 'com_analista' && item.analystId === analyst.id
  return true
}

const deadline = (item: ConsoleItem) =>
  item.state === 'aguardando_atendente' && item.handoff
    ? new Date(item.handoff.respondBy).getTime()
    : Number.POSITIVE_INFINITY

/** Inbox order: conversations waiting for an analyst first, earliest deadline on top; the rest keep their order. */
export function byUrgency(items: readonly ConsoleItem[]): ConsoleItem[] {
  return items.toSorted((a, b) => deadline(a) - deadline(b))
}

const IDLE_MS = 30 * 60_000

const contactIn = (iso: string, now: Date) => {
  const due = new Date(iso)
  const minutes = Math.max(0, Math.round((due.getTime() - now.getTime()) / 60_000))
  return minutes <= 120
    ? `contato em ${String(minutes)} min`
    : `contato até ${formatDeadline(due, now)}`
}

/** Status line of a conversation in the inbox ("Transferida · INC-20311", "Agent pediu ajuda · confiança 41%"). */
export function itemStatus(
  item: ConsoleItem,
  now: Date,
): { tone: StatusTone; text: string; strong: boolean } {
  const { handoff } = item
  if (item.state === 'aguardando_atendente' && handoff) {
    if (handoff.reason === 'baixa_confianca') {
      const confidence =
        handoff.confidence === null
          ? ''
          : ` · confiança ${String(Math.round(handoff.confidence * 100))}%`
      return { tone: 'warning', text: `Agent pediu ajuda${confidence}`, strong: true }
    }
    if (handoff.reason === 'caso_critico')
      return {
        tone: 'danger',
        text: `Caso crítico · ${contactIn(handoff.respondBy, now)}`,
        strong: true,
      }
    const [ticket] = handoff.ticketIds
    return {
      tone: 'danger',
      text: ticket
        ? `Transferida · ${ticket}`
        : `Transferida · ${contactIn(handoff.respondBy, now)}`,
      strong: true,
    }
  }
  if (item.state === 'com_analista')
    return { tone: 'primary', text: 'Em atendimento', strong: false }
  if (item.state === 'encerrada') return { tone: 'neutral', text: 'Encerrada', strong: false }
  const idle = item.preview && now.getTime() - new Date(item.preview.at).getTime() > IDLE_MS
  if (item.preview?.role === 'agent' && idle)
    return { tone: 'neutral', text: 'Resolvida pelo agent', strong: false }
  return { tone: 'success', text: 'Agent atendendo', strong: false }
}

/** Inbox timestamp: clock time today, otherwise the day. */
export function inboxTime(iso: string, now: Date): string {
  const at = new Date(iso)
  return formatDate(at) === formatDate(now) ? formatTime(at) : formatDate(at)
}
