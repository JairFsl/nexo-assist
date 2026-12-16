import { createTool } from '@mastra/core/tools'
import {
  canReopen,
  CategorySchema,
  classifyPriority,
  findSimilarTickets,
  formatDateTime,
  formatWeekdayDateTime,
  ImpactSchema,
  isOpen,
  normalizeSubcategory,
  PRIORITY_LABELS,
  PRIORITY_REASON_LABELS,
  REOPEN_WINDOW_DAYS,
  SeveritySchema,
  SLA_TARGETS,
  slaDeadline,
  TicketTypeSchema,
  type Ticket,
} from '@nexo/domain'
import { z } from 'zod'
import type { DraftPayload } from '../parts'
import { LEGACY_UNAVAILABLE, LEGACY_UNAVAILABLE_RESULT, type TurnContext } from '../turn'
import {
  changeBlocked,
  describeTicket,
  lookupOwnTicket,
  normalizeTicketId,
  turnOf,
} from './context'

const CONFIRMATION_INSTRUCTION =
  'O rascunho já aparece para o funcionário com Confirmar, Editar e Cancelar. Peça para ele conferir; nada foi criado ou alterado ainda.'

async function saveDraft(
  turn: TurnContext,
  tool: string,
  payload: DraftPayload,
  label: string,
  output: string,
) {
  const { store, conversation, recorder } = turn
  return recorder.step({ tool, label, input: null }, async () => {
    const draft = await store.createDraft(conversation.id, payload)
    recorder.draft = draft
    return { output: `${draft.label}: ${output}`, rule: 'abertura' as const, result: draft }
  })
}

async function ownTicket(turn: TurnContext, tool: string, rawId: string) {
  const ticketId = normalizeTicketId(rawId)
  return ticketId ? lookupOwnTicket(turn, tool, ticketId) : null
}

const NOT_FOUND = {
  erro: 'chamado_nao_encontrado',
  instrucao:
    'Diga que não encontrou esse número entre os chamados do funcionário e ofereça listar os chamados dele.',
} as const

const blocked = (instrucao: string) => ({ erro: 'nao_permitido', instrucao })

function duplicateCheck(
  turn: TurnContext,
  text: string,
  category: Ticket['category'],
  ignore: readonly string[],
) {
  const { reads, recorder, now } = turn
  return recorder.step(
    { tool: 'montar_rascunho', label: 'conferiu duplicidade', input: null },
    async (onRetry) => {
      const candidates = (await reads.list(onRetry)).filter(
        (ticket) =>
          !ignore.includes(ticket.id) && (isOpen(ticket.status) || canReopen(ticket, now)),
      )
      const [match] = findSimilarTickets({ text, category }, candidates)
      return {
        status: match ? ('bloqueado' as const) : ('ok' as const),
        output: match
          ? `${match.ticket.id} parece ser o mesmo problema`
          : 'nenhum chamado aberto ou recém-resolvido parecido',
        rule:
          match && !isOpen(match.ticket.status)
            ? ('reabertura' as const)
            : ('duplicidade' as const),
        result: match?.ticket ?? null,
      }
    },
  )
}

export const montarRascunho = createTool({
  id: 'montar_rascunho',
  description:
    'Monta o rascunho de um chamado novo para o funcionário conferir. Calcula prioridade e prazo pelas regras do service desk e confere duplicidade. Só use com todas as informações; não cria o chamado.',
  inputSchema: z.object({
    tipo: TicketTypeSchema.describe(
      'INC: algo parou ou não funciona. REQ: pedido de acesso, equipamento ou software.',
    ),
    titulo: z
      .string()
      .min(5)
      .max(90)
      .describe('Título curto e específico, ex.: "VPN não conecta no notebook — erro 809".'),
    descricao: z
      .string()
      .min(20)
      .max(800)
      .describe(
        'Para o analista não precisar perguntar de novo: o que acontece, desde quando, equipamento e sistema, o que já foi tentado e o impacto.',
      ),
    categoria: CategorySchema,
    subcategoria: z
      .string()
      .max(40)
      .nullable()
      .describe(
        'Em português, com acentos e inicial maiúscula, ex.: Notebook, VPN, Outlook, Conexão. null se não souber.',
      ),
    afetados: ImpactSchema.describe(
      'individual: só o funcionário; equipe: a equipe dele; empresa: várias áreas ou a empresa.',
    ),
    gravidade: SeveritySchema.describe(
      'parado: impede de trabalhar; atrapalha: algo com defeito, mas há alternativa; sem_urgencia: só pedidos e melhorias, nada quebrado.',
    ),
    compromisso_hoje: z
      .boolean()
      .describe('true se há um compromisso hoje que depende disso (reunião, entrega).'),
    chamados_diferentes: z
      .array(z.string())
      .describe('Números que o funcionário já disse serem de outro problema; normalmente vazio.'),
  }),
  execute: async (input, context) => {
    const turn = turnOf(context)
    const refusal = changeBlocked(turn)
    if (refusal) return blocked(refusal)
    const { recorder, now } = turn

    const duplicate = await duplicateCheck(
      turn,
      `${input.titulo} ${input.descricao}`,
      input.categoria,
      input.chamados_diferentes.flatMap((id) => normalizeTicketId(id) ?? []),
    )
    if (duplicate && duplicate !== LEGACY_UNAVAILABLE) {
      const open = isOpen(duplicate.status)
      return {
        erro: 'possivel_duplicidade',
        chamado_existente: describeTicket(duplicate, now),
        instrucao: open
          ? 'Já existe um chamado aberto que parece ser o mesmo problema: confirme com o funcionário e proponha complementá-lo (propor_complemento) em vez de abrir outro. Se ele disser que é outro problema, monte de novo informando o número em chamados_diferentes.'
          : `Há um chamado resolvido há menos de ${String(REOPEN_WINDOW_DAYS)} dias que parece ser o mesmo problema: proponha reabri-lo (propor_reabertura). Se for outro problema, monte de novo informando o número em chamados_diferentes.`,
      }
    }

    const decision = classifyPriority({
      type: input.tipo,
      impact: input.afetados,
      severity: input.gravidade,
      commitmentToday: input.compromisso_hoje,
    })
    const reason = PRIORITY_REASON_LABELS[decision.reason]
    recorder.note(
      {
        tool: 'montar_rascunho',
        label: 'classificou a prioridade',
        input: `${input.tipo} · afetados: ${input.afetados} · ${input.gravidade}${input.compromisso_hoje ? ' · compromisso hoje' : ''}`,
      },
      { output: `${PRIORITY_LABELS[decision.priority]}: ${reason}`, rule: 'prioridade' },
    )

    const target = SLA_TARGETS[decision.priority]
    const dueAt = slaDeadline(decision.priority, now)
    recorder.note(
      {
        tool: 'montar_rascunho',
        label: 'consultou o SLA',
        input: PRIORITY_LABELS[decision.priority],
      },
      { output: `resposta até ${formatDateTime(dueAt)} (${target.label})`, rule: 'prazo' },
    )

    const draft = await saveDraft(
      turn,
      'montar_rascunho',
      {
        kind: 'create',
        ticket: {
          type: input.tipo,
          title: input.titulo,
          description: input.descricao,
          category: input.categoria,
          subcategory: normalizeSubcategory(input.subcategoria),
          priority: decision.priority,
          impact: input.afetados,
        },
        priorityReason: reason,
        dueAt: dueAt.toISOString(),
        slaTarget: target.label,
      },
      'montou o rascunho',
      input.titulo,
    )
    return {
      rascunho: draft === LEGACY_UNAVAILABLE ? null : draft.label,
      prioridade: PRIORITY_LABELS[decision.priority],
      motivo_da_prioridade: reason,
      resposta_ate: formatWeekdayDateTime(dueAt),
      prazo: target.label,
      ...(duplicate === LEGACY_UNAVAILABLE && {
        aviso: 'Não foi possível conferir duplicidade agora: o sistema de chamados está instável.',
      }),
      instrucao:
        decision.priority === 'critica'
          ? `${CONFIRMATION_INSTRUCTION} Como é crítico, avise que ao confirmar um analista do plantão é chamado na hora.`
          : `${CONFIRMATION_INSTRUCTION} Explique a prioridade em uma frase.`,
    }
  },
})

export const proporComplemento = createTool({
  id: 'propor_complemento',
  description:
    'Prepara a atualização de um chamado aberto do funcionário com uma informação nova, para ele confirmar. Use em vez de abrir chamado duplicado.',
  inputSchema: z.object({
    numero: z.string().describe('Número do chamado aberto, ex.: INC-20311.'),
    mensagem: z
      .string()
      .min(5)
      .max(800)
      .describe(
        'Só a informação nova, escrita para o analista, sem perguntas nem pedidos ao agent.',
      ),
  }),
  execute: async ({ numero, mensagem }, context) => {
    const turn = turnOf(context)
    const refusal = changeBlocked(turn)
    if (refusal) return blocked(refusal)

    const ticket = await ownTicket(turn, 'propor_complemento', numero)
    if (ticket === LEGACY_UNAVAILABLE) return LEGACY_UNAVAILABLE_RESULT
    if (!ticket) return NOT_FOUND
    if (!isOpen(ticket.status)) {
      return blocked(
        canReopen(ticket, turn.now)
          ? 'Esse chamado já foi resolvido: proponha reabri-lo (propor_reabertura).'
          : `Esse chamado foi resolvido há mais de ${String(REOPEN_WINDOW_DAYS)} dias e não pode ser reaberto: monte um chamado novo citando o número dele.`,
      )
    }

    const draft = await saveDraft(
      turn,
      'propor_complemento',
      { kind: 'update', ticketId: ticket.id, ticketTitle: ticket.title, message: mensagem },
      'montou o complemento',
      `complemento do ${ticket.id}`,
    )
    turn.recorder.rule('duplicidade')
    return {
      rascunho: draft === LEGACY_UNAVAILABLE ? null : draft.label,
      chamado: describeTicket(ticket, turn.now),
      instrucao: CONFIRMATION_INSTRUCTION,
    }
  },
})

export const proporReabertura = createTool({
  id: 'propor_reabertura',
  description:
    'Prepara a reabertura de um chamado resolvido há até 7 dias, para o funcionário confirmar. Depois disso, o caminho é um chamado novo.',
  inputSchema: z.object({
    numero: z.string().describe('Número do chamado resolvido, ex.: INC-19877.'),
    motivo: z
      .string()
      .min(5)
      .max(800)
      .describe('Por que o problema voltou, escrito para o analista.'),
  }),
  execute: async ({ numero, motivo }, context) => {
    const turn = turnOf(context)
    const refusal = changeBlocked(turn)
    if (refusal) return blocked(refusal)
    const { recorder, now } = turn

    const ticket = await ownTicket(turn, 'propor_reabertura', numero)
    if (ticket === LEGACY_UNAVAILABLE) return LEGACY_UNAVAILABLE_RESULT
    if (!ticket) return NOT_FOUND
    if (isOpen(ticket.status)) {
      return blocked(
        'Esse chamado ainda está aberto: proponha complementá-lo (propor_complemento).',
      )
    }

    const reopenable = canReopen(ticket, now)
    const resolvedAt = formatDateTime(ticket.resolvedAt ?? now)
    recorder.note(
      { tool: 'propor_reabertura', label: 'conferiu a janela de reabertura', input: ticket.id },
      {
        status: reopenable ? 'ok' : 'bloqueado',
        output: `resolvido em ${resolvedAt}, ${reopenable ? 'dentro' : 'fora'} da janela de ${String(REOPEN_WINDOW_DAYS)} dias`,
        rule: 'reabertura',
      },
    )
    if (!reopenable) {
      return blocked(
        `Resolvido há mais de ${String(REOPEN_WINDOW_DAYS)} dias: não pode ser reaberto. Monte um chamado novo (montar_rascunho) citando o ${ticket.id} na descrição.`,
      )
    }

    const draft = await saveDraft(
      turn,
      'propor_reabertura',
      { kind: 'reopen', ticketId: ticket.id, ticketTitle: ticket.title, reason: motivo },
      'montou a reabertura',
      `reabertura do ${ticket.id}`,
    )
    return {
      rascunho: draft === LEGACY_UNAVAILABLE ? null : draft.label,
      chamado: describeTicket(ticket, now),
      instrucao: CONFIRMATION_INSTRUCTION,
    }
  },
})
