import type { HandoffReason } from './conversation'
import type { Action, Intent, RuleId } from './protocol'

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

export const HANDOFF_REASON_LABELS: Readonly<Record<HandoffReason, string>> = {
  pedido_do_funcionario: 'O funcionário pediu um analista',
  caso_critico: 'Caso crítico',
  chamado_vencido: 'Chamado com prazo vencido',
  baixa_confianca: 'O agent não teve segurança para decidir',
}
