import type { ReactNode } from 'react'
import { AnalystRail } from '@/components/shell/analyst-rail'
import { requireAnalyst } from '@/server/auth'
import { getConsole } from '@/server/services'

export default async function ConsoleLayout({ children }: { children: ReactNode }) {
  const analyst = await requireAnalyst()
  const inbox = await (await getConsole()).inbox()
  const pending = inbox.filter((item) => item.state === 'aguardando_atendente').length

  return (
    <div className="flex h-screen overflow-hidden">
      <AnalystRail name={analyst.name} email={analyst.email} pending={pending} />
      <div className="flex min-w-0 flex-1">{children}</div>
    </div>
  )
}
