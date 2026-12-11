import type { Metadata } from 'next'
import { TopBar } from '@/components/shell/top-bar'
import { Pill } from '@/components/ui/pill'
import { requireEmployee } from '@/server/auth'

export const metadata: Metadata = { title: 'Atendimento · Nexo Assist' }

export default async function AttendancePage() {
  await requireEmployee()

  return (
    <>
      <TopBar page="Atendimento">
        <Pill tone="success">Assistente online</Pill>
      </TopBar>
      <main className="flex-1">
        <h1 className="sr-only">Atendimento</h1>
      </main>
    </>
  )
}
