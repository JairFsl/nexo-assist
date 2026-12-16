import type { Metadata } from 'next'
import { ConsoleScreen } from '@/components/console/console-screen'
import { requireAnalyst } from '@/server/auth'
import { consoleSnapshot } from '@/server/console-snapshot'

export const metadata: Metadata = { title: 'Conversas · Nexo Assist' }

export default async function ConsolePage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string | string[] }>
}) {
  const analyst = await requireAnalyst()
  const { c } = await searchParams
  const snapshot = await consoleSnapshot(typeof c === 'string' ? c : null, { autoSelect: true })

  return (
    <ConsoleScreen
      initial={snapshot}
      analyst={{ id: analyst.id, team: analyst.team }}
      serverNow={new Date().toISOString()}
    />
  )
}
