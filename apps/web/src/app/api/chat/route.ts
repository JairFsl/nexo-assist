import { createHash } from 'node:crypto'
import {
  AssistantError,
  DraftEditSchema,
  type Assistant,
  type AssistantErrorCode,
  type TurnEvent,
  type TurnResult,
} from '@nexo/agent'
import { z } from 'zod'
import { toWire, type ChatEvent } from '@/lib/chat'
import { getCurrentUser } from '@/server/auth'
import type { EmployeeUser } from '@/server/directory'
import { getAssistant } from '@/server/services'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const id = z.number().int().positive()

const ActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('message'), text: z.string().max(4000) }),
  z.object({ type: z.literal('option'), messageId: id, optionId: z.string().max(40) }),
  z.object({ type: z.literal('select'), messageId: id, ticketId: z.string().max(20) }),
  z.object({ type: z.literal('confirm'), draftId: id }),
  z.object({ type: z.literal('cancel'), draftId: id }),
  DraftEditSchema.extend({ type: z.literal('edit'), draftId: id }),
  z.object({ type: z.literal('analyst') }),
  z.object({ type: z.literal('new_conversation') }),
])
type Action = z.infer<typeof ActionSchema>

/** Hash of the caller's IP: limits a visitor across the shared demo accounts without storing the address. */
function clientKey(request: Request): string {
  const ip =
    [
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim(),
      request.headers.get('x-real-ip'),
    ].find(Boolean) ?? 'local'
  return createHash('sha256').update(ip).digest('hex').slice(0, 32)
}

const TypingSchema = z.object({ type: z.literal('typing') })

const ERROR_MESSAGES: Readonly<Record<AssistantErrorCode | 'erro_interno', string>> = {
  mensagem_invalida: 'Escreva uma mensagem de até 2.000 caracteres.',
  limite_atingido: 'Limite atingido, inicie uma nova sessão!',
  conversa_encerrada: 'Esta conversa foi encerrada. Inicie uma nova para continuar.',
  conversa_com_analista: 'A conversa está com um analista agora.',
  ocupado: 'Ainda estou respondendo a mensagem anterior.',
  acao_invalida: 'Essa opção não está mais disponível.',
  nova_conversa_indisponivel: 'A conversa atual ainda está em andamento.',
  devagar: 'Você enviou muitas mensagens em pouco tempo. Espere um instante e tente de novo.',
  limite_diario:
    'O assistente atingiu o limite de uso de hoje. Você ainda pode falar com um analista.',
  rascunho_invalido: 'O título precisa de 5 a 120 caracteres e o texto, de 5 a 800.',
  modelo_nao_configurado:
    'O agent ainda não foi configurado: defina GOOGLE_GENERATIVE_AI_API_KEY no .env e reinicie o pnpm dev. Você ainda pode falar com um analista.',
  erro_interno: 'Algo deu errado do nosso lado. Tente de novo em instantes.',
}

async function result(assistant: Assistant, employee: EmployeeUser, done: TurnResult) {
  const { drafts, ...conversation } = await assistant.summary(employee)
  return {
    type: 'result',
    messages: toWire(done.messages),
    turns: toWire(done.turn ? [done.turn] : []),
    conversation: toWire(conversation),
    drafts,
  } satisfies ChatEvent
}

async function perform(
  assistant: Assistant,
  employee: EmployeeUser,
  action: Action,
  onEvent: (event: TurnEvent) => void,
  client: string,
): Promise<ChatEvent> {
  const options = { onEvent, client }
  switch (action.type) {
    case 'message':
      return result(
        assistant,
        employee,
        await assistant.sendMessage(employee, action.text, options),
      )
    case 'option':
      return result(
        assistant,
        employee,
        await assistant.chooseOption(employee, action.messageId, action.optionId, options),
      )
    case 'select':
      return result(
        assistant,
        employee,
        await assistant.selectTicket(employee, action.messageId, action.ticketId, options),
      )
    case 'confirm':
      return result(assistant, employee, await assistant.confirmDraft(employee, action.draftId))
    case 'cancel':
      return result(assistant, employee, await assistant.cancelDraft(employee, action.draftId))
    case 'analyst':
      return result(assistant, employee, await assistant.requestAnalyst(employee))
    case 'edit': {
      const { draftId, title, text } = action
      await assistant.editDraft(employee, draftId, {
        ...(title !== undefined && { title }),
        ...(text !== undefined && { text }),
      })
      return { type: 'view', view: toWire(await assistant.view(employee)) }
    }
    case 'new_conversation':
      return { type: 'view', view: toWire(await assistant.startNewConversation(employee)) }
  }
}

export async function GET() {
  const user = await getCurrentUser()
  if (user?.role !== 'employee') {
    return Response.json({ error: 'sessao_invalida' }, { status: 401 })
  }
  const view = await (await getAssistant()).view(user)
  return Response.json(toWire(view), { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (user?.role !== 'employee') {
    return Response.json({ error: 'sessao_invalida' }, { status: 401 })
  }
  const body: unknown = await request.json().catch(() => null)
  if (TypingSchema.safeParse(body).success) {
    await (await getAssistant()).typing(user)
    return new Response(null, { status: 204 })
  }
  const parsed = ActionSchema.safeParse(body)
  if (!parsed.success) return Response.json({ error: 'acao_invalida' }, { status: 400 })

  const encoder = new TextEncoder()
  let open = true
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: ChatEvent | TurnEvent) => {
        if (!open) return
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`))
        } catch {
          open = false
        }
      }
      try {
        send(await perform(await getAssistant(), user, parsed.data, send, clientKey(request)))
      } catch (error) {
        const code = error instanceof AssistantError ? error.code : 'erro_interno'
        if (code === 'erro_interno') console.error('[chat] falha ao atender', error)
        send({ type: 'error', code, message: ERROR_MESSAGES[code] })
      } finally {
        if (open) {
          open = false
          controller.close()
        }
      }
    },
    cancel() {
      open = false
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
    },
  })
}
