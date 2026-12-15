import { createTool } from '@mastra/core/tools'
import { searchArticles } from '@nexo/help-center'
import { z } from 'zod'
import { turnOf } from './context'

export const buscarCentralDeAjuda = createTool({
  id: 'buscar_central_de_ajuda',
  description:
    'Busca artigos da central de ajuda. Use antes de abrir chamado para dúvidas e problemas comuns; o resultado diz se o artigo vale para o computador do funcionário.',
  inputSchema: z.object({
    consulta: z.string().min(2).max(200).describe('Palavras-chave do problema ou da dúvida.'),
  }),
  execute: async ({ consulta }, context) => {
    const { employee, recorder } = turnOf(context)
    const os = employee.device.os
    return recorder.step(
      { tool: 'buscar_central_de_ajuda', label: 'buscou na central de ajuda', input: consulta },
      () => {
        const matches = searchArticles(consulta, { os })
        const [best] = matches
        const output = best
          ? best.appliesToUser
            ? `encontrou "${best.article.title}"`
            : `encontrou "${best.article.title}", mas ele não vale para ${os}`
          : 'nenhum artigo relacionado'
        return Promise.resolve({
          output,
          rule: best?.appliesToUser ? 'central_de_ajuda' : null,
          result: {
            sistema_do_funcionario: os,
            artigos: matches.map(({ article, appliesToUser }) => ({
              titulo: article.title,
              texto: article.body,
              vale_para_o_funcionario: appliesToUser,
            })),
          },
        })
      },
    )
  },
})
