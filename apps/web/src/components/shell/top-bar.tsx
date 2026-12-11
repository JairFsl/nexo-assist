import { ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'

interface TopBarProps {
  page: string
  children?: ReactNode
}

/** Employee page header: "Service desk de TI › page" breadcrumb and optional status on the right. */
export function TopBar({ page, children }: TopBarProps) {
  return (
    <header className="flex h-16 shrink-0 items-center gap-4 border-b border-rule px-8">
      <nav aria-label="Você está em" className="flex flex-1 items-center gap-2 text-ui">
        <span className="text-ink-3">Service desk de TI</span>
        <ChevronRight size={14} aria-hidden="true" className="text-ink-3" />
        <span aria-current="page" className="font-semibold text-ink">
          {page}
        </span>
      </nav>
      {children}
    </header>
  )
}
