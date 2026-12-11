'use client'

import { CircleCheck, KeyRound, Mail, RotateCcwKey } from 'lucide-react'
import { useActionState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { requestPasswordReset } from '@/server/profile-actions'

interface PasswordCardProps {
  email: string
  changedAgo: string
}

/** "Senha" card of the profile: last change and a simulated reset link with feedback. */
export function PasswordCard({ email, changedAgo }: PasswordCardProps) {
  const [sentAt, action, pending] = useActionState<string | null>(requestPasswordReset, null)

  return (
    <Card>
      <form action={action} className="flex items-center gap-4 p-6">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-desk">
          <KeyRound size={18} aria-hidden="true" className="text-ink-2" />
        </span>
        <div className="flex flex-1 flex-col gap-[3px]">
          <h2 className="text-body font-semibold text-ink">Senha</h2>
          <p className="text-ui text-ink-3">Alterada {changedAgo}</p>
        </div>
        <Button
          type="submit"
          variant="secondary"
          leadingIcon={RotateCcwKey}
          loading={pending}
          className="pr-3.5"
        >
          {sentAt ? 'Reenviar link' : 'Redefinir senha'}
        </Button>
      </form>
      <p
        role="status"
        className="flex items-center gap-2 border-t border-rule bg-desk px-6 py-3 text-[13px] text-ink-3"
      >
        {sentAt ? (
          <>
            <CircleCheck size={14} aria-hidden="true" className="shrink-0 text-success" />
            Link enviado para {email} às {sentAt}; vale por 30 minutos.
          </>
        ) : (
          <>
            <Mail size={14} aria-hidden="true" className="shrink-0" />
            Enviaremos um link de redefinição para {email}.
          </>
        )}
      </p>
    </Card>
  )
}
