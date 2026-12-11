import type { ReactNode } from 'react'
import { AnalystRail } from '@/components/shell/analyst-rail'
import { requireAnalyst } from '@/server/auth'

export default async function ConsoleLayout({ children }: { children: ReactNode }) {
  const analyst = await requireAnalyst()

  return (
    <div className="flex h-screen overflow-hidden">
      <AnalystRail name={analyst.name} email={analyst.email} />
      <div className="flex min-w-0 flex-1">{children}</div>
    </div>
  )
}
