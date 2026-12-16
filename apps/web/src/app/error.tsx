'use client'

import { useEffect } from 'react'
import { ErrorState } from '@/components/feedback/error-state'
import { Button } from '@/components/ui/button'

export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <ErrorState
      title="Algo deu errado do nosso lado"
      actions={<Button onClick={retry}>Tentar de novo</Button>}
    >
      Não consegui carregar esta tela agora. Tente de novo em instantes; se continuar, ligue no
      ramal 4000.
    </ErrorState>
  )
}
