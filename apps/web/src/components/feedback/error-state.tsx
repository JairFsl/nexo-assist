import { AlertTriangle } from 'lucide-react'
import type { ReactNode } from 'react'

interface ErrorStateProps {
  title: string
  children: ReactNode
  actions: ReactNode
}

/** Centered full-area message for failures and missing pages, with the next steps as actions. */
export function ErrorState({ title, children, actions }: ErrorStateProps) {
  return (
    <main className="flex min-h-0 flex-1 items-center justify-center bg-paper p-8">
      <div role="alert" className="flex max-w-md flex-col items-center gap-3 text-center">
        <span className="flex size-11 items-center justify-center rounded-full bg-warning-soft text-warning-text">
          <AlertTriangle size={20} aria-hidden="true" />
        </span>
        <h1 className="text-title font-semibold text-ink">{title}</h1>
        <p className="text-ui leading-normal text-ink-2">{children}</p>
        <div className="flex gap-1.5 pt-1">{actions}</div>
      </div>
    </main>
  )
}
