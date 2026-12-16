import { firstName } from '@nexo/domain/format'
import type { Metadata } from 'next'
import { seedAnalysts } from '@nexo/domain/seed'
import { ChatScreen } from '@/components/chat/chat-screen'
import { toWire } from '@/lib/chat'
import { getAssistant } from '@/server/services'
import { requireEmployee } from '@/server/auth'

const ANALYSTS = Object.fromEntries(
  seedAnalysts().map(({ id, name, team }) => [id, { name, team }]),
)

export const metadata: Metadata = { title: 'Atendimento · Nexo Assist' }

export default async function AttendancePage() {
  const employee = await requireEmployee()
  const view = await (await getAssistant()).view(employee)

  return (
    <ChatScreen
      key={view.id}
      initial={toWire(view)}
      firstName={firstName(employee.name)}
      analysts={ANALYSTS}
      serverNow={new Date().toISOString()}
    />
  )
}
