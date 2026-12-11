import type { Metadata } from 'next'
import { requireAnalyst } from '@/server/auth'

export const metadata: Metadata = { title: 'Conversas · Nexo Assist' }

export default async function ConsolePage() {
  await requireAnalyst()
  return (
    <main className="flex-1">
      <h1 className="sr-only">Conversas</h1>
    </main>
  )
}
