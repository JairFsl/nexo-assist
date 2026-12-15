import { z } from 'zod'
import { ImpactSchema, TicketTypeSchema, type Priority } from './ticket'

export const SeveritySchema = z.enum(['parado', 'atrapalha', 'sem_urgencia'])
export type Severity = z.infer<typeof SeveritySchema>

export const PriorityAssessmentSchema = z.object({
  type: TicketTypeSchema,
  impact: ImpactSchema,
  severity: SeveritySchema,
  commitmentToday: z.boolean(),
})
export type PriorityAssessment = z.infer<typeof PriorityAssessmentSchema>

export type PriorityReason =
  | 'parado_coletivo'
  | 'compromisso_mesmo_dia'
  | 'impede_trabalho'
  | 'com_alternativa'
  | 'sem_urgencia'

export const PRIORITY_REASON_LABELS: Readonly<Record<PriorityReason, string>> = {
  parado_coletivo: 'algo parado para uma equipe ou para a empresa',
  compromisso_mesmo_dia: 'há um compromisso no mesmo dia',
  impede_trabalho: 'impede uma pessoa de trabalhar',
  com_alternativa: 'atrapalha, mas há alternativa',
  sem_urgencia: 'pedido ou melhoria sem urgência',
}

export interface PriorityDecision {
  priority: Priority
  reason: PriorityReason
}

/** Applies the Annex A matrix: impact (who is affected) × urgency (what is at stake); an incident is never "low". */
export function classifyPriority({
  type,
  impact,
  severity: reported,
  commitmentToday,
}: PriorityAssessment): PriorityDecision {
  const severity = type === 'INC' && reported === 'sem_urgencia' ? 'atrapalha' : reported
  if (severity === 'parado' && impact !== 'individual') {
    return { priority: 'critica', reason: 'parado_coletivo' }
  }
  if (commitmentToday) return { priority: 'alta', reason: 'compromisso_mesmo_dia' }
  if (severity === 'parado') return { priority: 'alta', reason: 'impede_trabalho' }
  if (severity === 'atrapalha') return { priority: 'media', reason: 'com_alternativa' }
  return { priority: 'baixa', reason: 'sem_urgencia' }
}
