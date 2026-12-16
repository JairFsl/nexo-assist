import { MessageCircle } from 'lucide-react'
import Link from 'next/link'
import { NexoMark } from '@/components/brand/nexo-mark'
import { Avatar } from '@/components/ui/avatar'
import { SignOutButton, UserIdentity } from './account'
import { PendingBadge } from './pending-badge'

interface AnalystRailProps {
  name: string
  email: string
  pending: number
}

/** Analyst console rail: logo, conversations shortcut and the analyst avatar with a sign-out menu. */
export function AnalystRail({ name, email, pending }: AnalystRailProps) {
  return (
    <nav
      aria-label="Console"
      className="flex w-16 shrink-0 flex-col items-center gap-1.5 border-r border-rule bg-desk py-4"
    >
      <div className="flex size-10 items-center justify-center pb-2">
        <NexoMark size={22} className="text-nexo-mark" />
      </div>
      <Link
        href="/console"
        aria-current="page"
        aria-label="Conversas"
        title="Conversas"
        className="relative flex size-10 items-center justify-center rounded-xl bg-paper text-ink shadow-raised focus-visible:outline-2 focus-visible:outline-cta"
      >
        <MessageCircle size={19} aria-hidden="true" />
        <PendingBadge initial={pending} />
      </Link>

      <button
        type="button"
        popoverTarget="analyst-menu"
        aria-label={`${name}: abrir menu da conta`}
        className="mt-auto rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cta"
      >
        <Avatar name={name} tone="brand" online ringClassName="ring-desk" />
      </button>
      <div
        id="analyst-menu"
        popover="auto"
        className="[inset:auto] bottom-4 left-[72px] m-0 w-56 rounded-xl bg-paper p-1.5 shadow-card outline -outline-offset-1 outline-stroke-soft"
      >
        <div className="px-2.5 py-2">
          <UserIdentity name={name} email={email} />
        </div>
        <SignOutButton />
      </div>
    </nav>
  )
}
