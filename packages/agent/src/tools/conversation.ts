import { createTool } from '@mastra/core/tools'
import { isOpen, isOverdue, type Ticket } from '@nexo/domain'
import { z } from 'zod'
import { HandoffReasonSchema } from '../conversation'
import { handOff } from '../handoff'
import { LEGACY_UNAVAILABLE, type TurnContext } from '../turn'
import { normalizeTicketId, turnOf } from './context'

export const perguntarComOpcoes = createTool({
  id: 'perguntar_com_opcoes',
  description:
    'Mostra uma pergunta com opções rápidas (botões) para o funcionário responder com um clique, ex.: quem está sendo afetado.',
  inputSchema: z.object({
    pergunta: z
      .string()
      .max(120)
      .describe('A pergunta, ex.: "Quem está sendo afetado?". Não repita no texto da resposta.'),
    opcoes: z.array(z.string().min(1).max(40)).min(2).max(4),
  }),
  execute: ({ pergunta, opcoes }, context) => {
    const { recorder } = turnOf(context)
    if (recorder.tickets.some((ticket) => ticket.overdue)) {
      return Promise.resolve({
        exibido: false,
        instrucao:
          'A oferta de analista já aparece com o chamado vencido; não ofereça outras opções.',
      })
    }
    recorder.ask(
      pergunta,
      opcoes.map((label, index) => ({ id: `opcao-${String(index + 1)}`, label, action: 'reply' })),
    )
    return Promise.resolve({
      exibido: true,
      instrucao: 'As opções já aparecem abaixo do seu texto.',
    })
  },
})

async function openTickets(
  { reads, recorder }: TurnContext,
  ids: readonly string[],
): Promise<Ticket[]> {
  const wanted = new Set(ids.flatMap((id) => normalizeTicketId(id) ?? []))
  if (wanted.size === 0) return []
  const tickets = await recorder.step(
    {
      tool: 'transferir_para_analista',
      label: 'conferiu os chamados citados',
      input: [...wanted].join(', '),
    },
    async (onRetry) => {
      const own = (await reads.list(onRetry)).filter(
        (ticket) => wanted.has(ticket.id) && isOpen(ticket.status),
      )
      return { output: own.map((ticket) => ticket.id).join(', ') || 'nenhum aberto', result: own }
    },
  )
  return tickets === LEGACY_UNAVAILABLE ? [] : tickets
}

export const transferirParaAnalista = createTool({
  id: 'transferir_para_analista',
  description:
    'Transfere a conversa para um analista humano, com um resumo do caso. Use quando o funcionário pedir, em caso crítico, em chamado com prazo vencido (se ele aceitar) ou quando não souber como ajudar.',
  inputSchema: z.object({
    motivo: HandoffReasonSchema,
    resumo: z
      .string()
      .min(20)
      .max(1200)
      .describe(
        'Resumo para o analista não precisar perguntar de novo: problema, o que já foi tentado, chamados envolvidos e o que o funcionário espera.',
      ),
    chamados: z
      .array(z.string())
      .describe('Números dos chamados do funcionário envolvidos; pode ser vazio.'),
  }),
  execute: async ({ motivo, resumo, chamados }, context) => {
    const turn = turnOf(context)
    if (turn.recorder.handoff) return { transferido: true }
    const open = await openTickets(turn, chamados)
    const overdue = open.some((ticket) => isOverdue(ticket, turn.now))
    const handoff = await handOff(turn, {
      reason: motivo === 'chamado_vencido' && !overdue ? 'pedido_do_funcionario' : motivo,
      summary: resumo,
      ticketIds: open.map((ticket) => ticket.id),
      confidence: turn.recorder.understanding?.confidence ?? null,
      actor: 'agent',
    })
    if (!handoff) return { transferido: false, instrucao: 'A conversa não está mais com o agent.' }
    return {
      transferido: true,
      fila: handoff.team,
      instrucao:
        'Avise que um analista vai assumir, que ele já recebe o resumo e que as próximas mensagens vão direto para ele. Não faça mais perguntas.',
    }
  },
})
