import { Lock } from 'lucide-react'
import type { Metadata } from 'next'
import { PasswordCard } from '@/components/profile/password-card'
import { TopBar } from '@/components/shell/top-bar'
import { Card } from '@/components/ui/card'
import { formatDaysAgo } from '@/lib/format'
import { requireEmployee } from '@/server/auth'

export const metadata: Metadata = { title: 'Meu perfil · Nexo Assist' }

export default async function ProfilePage() {
  const employee = await requireEmployee()

  return (
    <>
      <TopBar page="Meu perfil" />
      <main className="flex flex-1 justify-center overflow-y-auto px-10 py-12">
        <div className="flex w-[600px] flex-col gap-8">
          <div className="flex flex-col gap-1.5">
            <h1 className="text-[24px] font-bold tracking-[-0.4px] text-ink">Meu perfil</h1>
            <p className="text-body text-ink-3">Seus dados de acesso ao service desk de TI.</p>
          </div>

          <Card>
            <dl>
              <div className="flex items-center gap-4 border-b border-rule px-6 py-5">
                <dt className="w-40 text-ui text-ink-3">Nome</dt>
                <dd className="flex-1 text-body font-medium text-ink">{employee.name}</dd>
              </div>
              <div className="flex items-center gap-4 px-6 py-5">
                <dt className="w-40 text-ui text-ink-3">E-mail corporativo</dt>
                <dd className="flex-1 text-body font-medium text-ink">{employee.email}</dd>
                <dd className="flex items-center gap-[5px] text-label text-ink-3">
                  <Lock size={13} aria-hidden="true" />
                  Gerenciado pela TI
                </dd>
              </div>
            </dl>
          </Card>

          <PasswordCard
            email={employee.email}
            changedAgo={formatDaysAgo(employee.passwordChangedAt)}
          />
        </div>
      </main>
    </>
  )
}
