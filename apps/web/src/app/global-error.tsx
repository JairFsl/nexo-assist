'use client'

import './globals.css'

export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="pt-BR">
      <body className="flex min-h-screen items-center justify-center bg-paper p-8 font-sans text-ink">
        <title>Nexo Assist</title>
        <div role="alert" className="flex max-w-md flex-col items-center gap-3 text-center">
          <h1 className="text-title font-semibold">O Nexo Assist ficou fora do ar</h1>
          <p className="text-ui text-ink-2">
            Tente de novo em instantes; se continuar, ligue no ramal 4000.
          </p>
          <button
            type="button"
            onClick={retry}
            className="h-9 rounded-lg bg-cta px-3.5 text-ui font-semibold text-white"
          >
            Tentar de novo
          </button>
        </div>
      </body>
    </html>
  )
}
