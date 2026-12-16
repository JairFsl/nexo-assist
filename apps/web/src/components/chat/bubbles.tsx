import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

/** Employee message: dark bubble aligned to the right. */
export function UserBubble({ children }: { children: ReactNode }) {
  return (
    <div className="flex justify-end">
      <p className="max-w-[520px] rounded-[12px_12px_4px_12px] bg-ink px-4 py-[11px] text-body leading-[1.45] break-words whitespace-pre-wrap text-white">
        {children}
      </p>
    </div>
  )
}

/** Agent text bubble; quick options and the question render inside it. */
export function AgentBubble({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'flex w-full max-w-[600px] flex-col gap-3 rounded-[4px_12px_12px_12px] border border-rule bg-paper px-4 py-3 text-body leading-normal text-ink',
        className,
      )}
    >
      {children}
    </div>
  )
}

/** Analyst message in the employee chat: green bubble with the analyst's team. */
export function AnalystBubble({ team, children }: { team: string; children: ReactNode }) {
  return (
    <article aria-label={`Mensagem do ${team}`} className="flex flex-col gap-1.5">
      <span className="text-label font-semibold text-ink">{team}</span>
      <p className="max-w-[600px] rounded-[4px_12px_12px_12px] bg-bubble-human px-4 py-3 text-body leading-normal whitespace-pre-wrap text-ink">
        {children}
      </p>
    </article>
  )
}
