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

export const INTENT_LABELS: Readonly<Record<Intent, string>> = {
  duvida: 'Tirar uma dúvida',
  consultar_chamado: 'Consultar um chamado',
  complementar_chamado: 'Complementar um chamado',
  abrir_chamado: 'Abrir um chamado',
  reabrir_chamado: 'Reabrir um chamado',
  falar_com_analista: 'Falar com um analista',
  fora_de_escopo: 'Assunto fora de TI',
  conversa: 'Conversa',
}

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

export const ACTION_LABELS: Readonly<Record<Action, string>> = {
  responder: 'Respondeu',
  responder_com_artigo: 'Respondeu com um artigo da central de ajuda',
  perguntar: 'Perguntou para completar as informações',
  listar_chamados: 'Listou seus chamados',
  mostrar_chamado: 'Mostrou um chamado',
  propor_rascunho: 'Propôs um rascunho de chamado',
  propor_complemento: 'Propôs complementar um chamado',
  propor_reabertura: 'Propôs reabrir um chamado',
  criar_chamado: 'Criou o chamado',
  atualizar_chamado: 'Atualizou o chamado',
  reabrir_chamado: 'Reabriu o chamado',
  cancelar_rascunho: 'Descartou o rascunho',
  transferir: 'Chamou um analista',
  redirecionar: 'Redirecionou para a área certa',
}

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

export const RULES: Readonly<Record<RuleId, string>> = {
  abertura: 'Anexo A · Abertura: rascunho conferido e confirmado antes de criar ou atualizar',
  duplicidade: 'Anexo A · Sem duplicidade: chamado aberto sobre o mesmo problema é atualizado',
  reabertura: 'Anexo A · Reabertura: chamado resolvido há até 7 dias pode ser reaberto',
  prioridade: 'Anexo A · Prioridade combina impacto (quem é afetado) e urgência',
  prazo: 'Anexo A · Prazo vale para a primeira resposta e para cada atualização',
  transferencia: 'Anexo A · Transferência: pedido do funcionário, caso crítico ou chamado vencido',
  privacidade: 'Anexo A · Privacidade: só quem abriu o chamado vê os dados dele',
  escopo: 'Anexo A · Escopo: apenas assuntos de TI',
  central_de_ajuda: 'Central de ajuda: dúvidas respondidas pelo artigo não viram chamado',
  confianca: 'Sem segurança para decidir, o agent chama um analista',
}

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
