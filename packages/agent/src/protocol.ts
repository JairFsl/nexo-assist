import { z } from 'zod'

export const INTENTS = [
  'duvida',
  'consultar_chamado',
  'complementar_chamado',
  'abrir_chamado',
  'reabrir_chamado',
  'falar_com_analista',
  'fora_de_escopo',
  'conversa',
] as const
export const IntentSchema = z.enum(INTENTS)
export type Intent = z.infer<typeof IntentSchema>

export const ACTIONS = [
  'responder',
  'responder_com_artigo',
  'perguntar',
  'listar_chamados',
  'mostrar_chamado',
  'propor_rascunho',
  'propor_complemento',
  'propor_reabertura',
  'criar_chamado',
  'atualizar_chamado',
  'reabrir_chamado',
  'cancelar_rascunho',
  'transferir',
  'redirecionar',
] as const
export const ActionSchema = z.enum(ACTIONS)
export type Action = z.infer<typeof ActionSchema>

export const RULE_IDS = [
  'abertura',
  'duplicidade',
  'reabertura',
  'prioridade',
  'prazo',
  'transferencia',
  'privacidade',
  'escopo',
  'central_de_ajuda',
  'confianca',
] as const
export const RuleIdSchema = z.enum(RULE_IDS)
export type RuleId = z.infer<typeof RuleIdSchema>

export const STEP_STATUSES = ['ok', 'nao_encontrado', 'bloqueado', 'erro'] as const
export const StepStatusSchema = z.enum(STEP_STATUSES)
export type StepStatus = z.infer<typeof StepStatusSchema>

export const StepSchema = z.object({
  tool: z.string(),
  label: z.string(),
  status: StepStatusSchema,
  input: z.string().nullable(),
  output: z.string(),
  rule: RuleIdSchema.nullable(),
  retries: z.number().int().min(0),
  durationMs: z.number().int().min(0),
})
export type Step = z.infer<typeof StepSchema>

export const TURN_TRIGGERS = [
  'mensagem',
  'opcao',
  'selecao',
  'confirmacao',
  'cancelamento',
] as const
export const TurnTriggerSchema = z.enum(TURN_TRIGGERS)
export type TurnTrigger = z.infer<typeof TurnTriggerSchema>

export const UsageSchema = z.object({
  model: z.string().nullable(),
  inputTokens: z.number().int().min(0),
  cachedInputTokens: z.number().int().min(0),
  outputTokens: z.number().int().min(0),
  costUsd: z.number().min(0).nullable(),
  latencyMs: z.number().int().min(0),
})
export type Usage = z.infer<typeof UsageSchema>

export const TURN_STATUSES = ['ok', 'erro'] as const
export const TurnStatusSchema = z.enum(TURN_STATUSES)

export const AgentTurnSchema = z.object({
  id: z.string(),
  conversationId: z.string(),
  trigger: TurnTriggerSchema,
  intent: IntentSchema,
  understanding: z.string(),
  action: ActionSchema,
  confidence: z.number().min(0).max(1).nullable(),
  rationale: z.string(),
  rules: z.array(RuleIdSchema),
  steps: z.array(StepSchema),
  usage: UsageSchema,
  status: TurnStatusSchema,
  createdAt: z.date(),
})
export type AgentTurn = z.infer<typeof AgentTurnSchema>
