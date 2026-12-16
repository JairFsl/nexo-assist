import { createTool } from '@mastra/core/tools'
import { z } from 'zod'
import { IntentSchema } from '../protocol'
import { CONFIDENCE_THRESHOLD, turnOf } from './context'

const CERTAINTY = { alta: 0.9, media: 0.65, baixa: 0.3 } as const

export const registrarEntendimento = createTool({
  id: 'registrar_entendimento',
  description:
    'Registra, no início de cada turno, o que você entendeu do pedido, com que segurança e por quê. Chame junto com as demais ferramentas do turno.',
  inputSchema: z.object({
    intencao: IntentSchema,
    entendimento: z.string().max(240).describe('Uma frase curta com o que o funcionário quer.'),
    certeza: z
      .enum(['alta', 'media', 'baixa'])
      .describe(
        'alta: o pedido é explícito e a ação não depende de suposição. media: você supôs algo, a mensagem tem mais de uma leitura ou você está perguntando para completar. baixa: você não sabe como ajudar.',
      ),
    justificativa: z
      .string()
      .max(400)
      .describe('Por que esta ação, citando a regra do service desk aplicada.'),
  }),
  execute: ({ intencao, entendimento, certeza, justificativa }, context) => {
    const { recorder } = turnOf(context)
    const confianca = CERTAINTY[certeza]
    recorder.understanding = {
      intent: intencao,
      understanding: entendimento,
      confidence: confianca,
      rationale: justificativa,
    }
    return Promise.resolve(
      confianca < CONFIDENCE_THRESHOLD
        ? {
            registrado: true,
            instrucao:
              'Confiança baixa: não prepare alterações. Pergunte o que falta; se continuar sem saber como ajudar, um analista assume.',
          }
        : { registrado: true },
    )
  },
})
