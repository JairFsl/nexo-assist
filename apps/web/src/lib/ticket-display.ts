import type { Impact, Priority, TicketStatus } from '@nexo/domain'
import type { StatusTone } from '@/components/ui/status-dot'

export const STATUS_TONES: Readonly<Record<TicketStatus, StatusTone>> = {
  aguardando_analista: 'warning',
  em_andamento: 'primary',
  aprovado: 'success',
  resolvido: 'neutral',
}

export const PRIORITY_TONES: Readonly<Record<Priority, StatusTone>> = {
  critica: 'danger',
  alta: 'warning',
  media: 'neutral-strong',
  baixa: 'neutral-soft',
}

export const IMPACT_LABELS: Readonly<Record<Impact, string>> = {
  individual: 'Somente você',
  equipe: 'Sua equipe',
  empresa: 'Toda a empresa',
}

const TONE_TEXT: Partial<Record<StatusTone, string>> = {
  warning: 'text-warning-text',
  primary: 'text-primary-text',
  success: 'text-success-text',
  danger: 'text-danger-text',
}

/** Text color that matches a status dot tone, for labels next to the dot. */
export const toneText = (tone: StatusTone) => TONE_TEXT[tone] ?? 'text-ink-3'
