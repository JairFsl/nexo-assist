import 'server-only'
import { ConsoleError, type InboxItem } from '@nexo/agent'
import { seedAnalysts, seedEmployees } from '@nexo/domain/seed'
import { AVATAR_TONES } from '@/lib/avatar'
import { toWire } from '@/lib/chat'
import type { ConsoleItem, ConsoleSnapshot } from '@/lib/console'
import { findUser } from './directory'
import { getConsole } from './services'

const EMPLOYEE_ORDER = seedEmployees(new Date()).map((employee) => employee.id)

function withPerson(item: InboxItem): ConsoleItem {
  const person = findUser(item.employeeId, 'employee')
  const index = EMPLOYEE_ORDER.indexOf(item.employeeId)
  return {
    ...toWire(item),
    name: person?.name ?? item.employeeId,
    department: person && 'department' in person ? person.department : '',
    tone: AVATAR_TONES[Math.max(index, 0) % AVATAR_TONES.length] ?? 'blue',
  }
}

const ANALYSTS = Object.fromEntries(
  seedAnalysts().map(({ id, name, team }) => [id, { name, team }]),
)

interface SnapshotOptions {
  autoSelect?: boolean
  includeTickets?: boolean
}

/** Inbox for the console plus the selected conversation (history, decisions and the employee's tickets). */
export async function consoleSnapshot(
  selectedId: string | null,
  { autoSelect = false, includeTickets = true }: SnapshotOptions = {},
): Promise<ConsoleSnapshot> {
  const desk = await getConsole()
  const inbox = (await desk.inbox()).map(withPerson)
  const chosen =
    selectedId ??
    (autoSelect
      ? inbox.find((item) => item.state === 'aguardando_atendente')?.conversationId
      : undefined)
  const opened = chosen
    ? await desk.open(chosen, { includeTickets }).catch((error: unknown) => {
        if (error instanceof ConsoleError && error.code === 'conversa_inexistente') return null
        throw error
      })
    : null
  if (!opened) return { inbox, selected: null, analysts: ANALYSTS }
  const { item, ...rest } = opened
  return { inbox, selected: { ...toWire(rest), item: withPerson(item) }, analysts: ANALYSTS }
}
