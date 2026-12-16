import { createTool } from '@mastra/core/tools'
import { formatDateTime, isOpen, isOverdue, type Ticket, type TicketDetail } from '@nexo/domain'
import { z } from 'zod'
import { toTicketCard } from '../parts'
import { LEGACY_UNAVAILABLE, LEGACY_UNAVAILABLE_RESULT } from '../turn'
import { describeTicket, lookupOwnTicket, normalizeTicketId, slaSummary, turnOf } from './context'

const SITUATIONS: Readonly<
  Record<'abertos' | 'resolvidos' | 'todos', (ticket: Ticket) => boolean>
> = {
  abertos: (ticket) => isOpen(ticket.status),
  resolvidos: (ticket) => !isOpen(ticket.status),
  todos: () => true,
}

const NOT_FOUND = {
  encontrado: false,
  instrucao:
    'Diga que não encontrou esse número entre os chamados do funcionário, sem confirmar se ele existe, e ofereça listar os chamados dele.',
} as const

const SITUATION_WORDS = {
  abertos: ['aberto', 'abertos'],
  resolvidos: ['resolvido', 'resolvidos'],
  todos: ['no total', 'no total'],
} as const

const ticketCount = (total: number, situation: keyof typeof SITUATION_WORDS) => {
  if (total === 0)
    return situation === 'todos'
      ? 'nenhum chamado'
      : `nenhum chamado ${SITUATION_WORDS[situation][0]}`
  const [one, many] = SITUATION_WORDS[situation]
  return `${String(total)} ${total === 1 ? 'chamado' : 'chamados'} ${total === 1 ? one : many}`
}

export const listarMeusChamados = createTool({
  id: 'listar_meus_chamados',
  description:
    'Lista os chamados do funcionário (só os dele). Use para saber o status sem o número e antes de abrir um chamado novo.',
  inputSchema: z.object({
    situacao: z.enum(['abertos', 'resolvidos', 'todos']),
    mostrar_para_escolha: z
      .boolean()
      .describe(
        'true quando o funcionário quer saber de um chamado e não disse qual: mostra a lista para ele escolher.',
      ),
  }),
  execute: async ({ situacao, mostrar_para_escolha }, context) => {
    const { reads, recorder, now } = turnOf(context)
    const selected = await recorder.step(
      { tool: 'listar_meus_chamados', label: 'consultou seus chamados', input: situacao },
      async (onRetry) => {
        const tickets = (await reads.list(onRetry)).filter(SITUATIONS[situacao])
        const overdue = tickets.filter((ticket) => isOverdue(ticket, now)).length
        return {
          output: `${ticketCount(tickets.length, situacao)}${overdue ? `, ${String(overdue)} com prazo vencido` : ''}`,
          result: tickets,
        }
      },
    )
    if (selected === LEGACY_UNAVAILABLE) return LEGACY_UNAVAILABLE_RESULT

    const cards = selected.map((ticket) => toTicketCard(ticket, now))
    let exibido: 'lista' | 'card' | 'nada' = 'nada'
    if (mostrar_para_escolha && cards.length > 1) {
      recorder.choice = {
        type: 'ticket_choice',
        tickets: cards.map(({ id, title, status, createdAt, overdue }) => ({
          id,
          title,
          status,
          createdAt,
          overdue,
        })),
      }
      exibido = 'lista'
    } else if (mostrar_para_escolha && cards[0]) {
      recorder.showTicket(cards[0])
      exibido = 'card'
    }
    return {
      chamados: selected.map((ticket) => describeTicket(ticket, now)),
      exibido_ao_funcionario: exibido,
    }
  },
})

function updatesForModel(detail: TicketDetail) {
  return detail.updates.slice(-3).map((update) => ({
    autor: update.author,
    tipo: update.kind,
    mensagem: update.message,
    em: formatDateTime(update.createdAt),
  }))
}

export const consultarChamado = createTool({
  id: 'consultar_chamado',
  description:
    'Mostra um chamado do funcionário pelo número (ex.: INC-20311), com status, prazo e últimas atualizações. Chamados de outras pessoas não são encontrados.',
  inputSchema: z.object({ numero: z.string().describe('Número do chamado, ex.: INC-20311.') }),
  execute: async ({ numero }, context) => {
    const turn = turnOf(context)
    const ticketId = normalizeTicketId(numero)
    if (!ticketId) {
      return {
        encontrado: false,
        instrucao: 'Número inválido: peça o número no formato INC-12345.',
      }
    }

    const detail = await lookupOwnTicket(turn, 'consultar_chamado', ticketId)
    if (detail === LEGACY_UNAVAILABLE) return LEGACY_UNAVAILABLE_RESULT
    if (!detail) return NOT_FOUND

    const { recorder, now } = turn
    const overdue = isOverdue(detail, now)
    recorder.note(
      { tool: 'consultar_chamado', label: 'calculou o prazo', input: detail.priority },
      { output: slaSummary(detail, now), rule: 'prazo' },
    )
    recorder.showTicket(toTicketCard(detail, now))

    return {
      encontrado: true,
      chamado: { ...describeTicket(detail, now), descricao: detail.description },
      ultimas_atualizacoes: updatesForModel(detail),
      exibido_ao_funcionario: 'card',
      ...(overdue && {
        instrucao:
          'O prazo venceu: diga há quanto tempo está sem atualização, compare com o prazo da prioridade e pergunte se quer que você chame um analista. As opções já aparecem para ele.',
      }),
    }
  },
})
