import { createTool } from '@mastra/core/tools'
import { z } from 'zod'
import { IntentSchema } from '../protocol'
import { CONFIDENCE_THRESHOLD, turnOf } from './context'

export const registrarEntendimento = createTool({
  id: 'registrar_entendimento',
  description:
    'Registra, no início de cada turno, o que você entendeu do pedido, com que segurança e por quê. Chame junto com as demais ferramentas do turno.',
  inputSchema: z.object({
    intencao: IntentSchema,
    entendimento: z.string().max(240).describe('Uma frase curta com o que o funcionário quer.'),
    confianca: z
      .number()
      .min(0)
      .max(1)
      .describe(
        'Segurança de que entendeu o pedido e escolheu a ação certa (0 a 1). Perguntar o que falta é uma ação segura; use valores baixos só quando não souber como ajudar.',
      ),
    justificativa: z
      .string()
      .max(400)
      .describe('Por que esta ação, citando a regra do service desk aplicada.'),
  }),
  execute: ({ intencao, entendimento, confianca, justificativa }, context) => {
    const { recorder } = turnOf(context)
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
