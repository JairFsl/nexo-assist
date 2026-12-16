import Link from 'next/link'
import { ErrorState } from '@/components/feedback/error-state'

export default function NotFound() {
  return (
    <ErrorState
      title="Página não encontrada"
      actions={
        <Link
          href="/entrar"
          className="inline-flex h-9 items-center rounded-lg bg-cta px-3.5 text-ui font-semibold text-white"
        >
          Voltar ao início
        </Link>
      }
    >
      O endereço que você abriu não existe no Nexo Assist.
    </ErrorState>
  )
}
