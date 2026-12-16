import { ConsoleError } from '@nexo/agent'
import { z } from 'zod'
import { getCurrentUser } from '@/server/auth'
import { consoleSnapshot } from '@/server/console-snapshot'
import { getConsole } from '@/server/services'

export const dynamic = 'force-dynamic'

const conversationId = z.uuid()

const ActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('assume'), conversationId }),
  z.object({ type: z.literal('give_back'), conversationId }),
  z.object({ type: z.literal('close'), conversationId }),
  z.object({ type: z.literal('reply'), conversationId, text: z.string().max(4000) }),
])

const ERROR_MESSAGES: Record<string, string> = {
  conversa_inexistente: 'Essa conversa não existe mais.',
  acao_invalida: 'A conversa mudou de estado; a lista foi atualizada.',
  mensagem_invalida: 'Escreva uma mensagem de até 4.000 caracteres.',
  conversa_de_outro_analista: 'Outro analista já assumiu esta conversa.',
}

async function analyst() {
  const user = await getCurrentUser()
  return user?.role === 'analyst' ? user : null
}

const noStore = { 'Cache-Control': 'no-store' }

export async function GET(request: Request) {
  if (!(await analyst())) return Response.json({ error: 'sessao_invalida' }, { status: 401 })
  const params = new URL(request.url).searchParams
  const valid = conversationId.safeParse(params.get('c'))
  const snapshot = await consoleSnapshot(valid.success ? valid.data : null, {
    includeTickets: params.get('t') !== '0',
  })
  return Response.json(snapshot, { headers: noStore })
}

export async function POST(request: Request) {
  const user = await analyst()
  if (!user) return Response.json({ error: 'sessao_invalida' }, { status: 401 })
  const parsed = ActionSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: 'acao_invalida' }, { status: 400 })

  const action = parsed.data
  const desk = await getConsole()
  let error: string | null = null
  try {
    if (action.type === 'assume') await desk.assume(user, action.conversationId)
    else if (action.type === 'give_back') await desk.giveBack(user, action.conversationId)
    else if (action.type === 'close') await desk.close(user, action.conversationId)
    else await desk.reply(user, action.conversationId, action.text)
  } catch (caught) {
    if (!(caught instanceof ConsoleError)) throw caught
    error = ERROR_MESSAGES[caught.code] ?? 'Não foi possível concluir a ação.'
  }
  return Response.json(
    { ...(await consoleSnapshot(action.conversationId)), error },
    { headers: noStore },
  )
}
