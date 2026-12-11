import { LogOut } from 'lucide-react'
import { cn } from '@/lib/cn'
import { logout } from '@/server/auth-actions'

/** Signed-in user's name over their e-mail, truncated to the available width. */
export function UserIdentity({ name, email }: { name: string; email: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-px">
      <span className="truncate text-ui font-semibold text-ink">{name}</span>
      <span className="truncate text-caption text-ink-3">{email}</span>
    </div>
  )
}

/** "Sair" row that ends the session through the logout server action. */
export function SignOutButton({ className }: { className?: string }) {
  return (
    <form action={logout}>
      <button
        type="submit"
        className={cn(
          'flex h-[34px] w-full items-center gap-2.5 rounded-lg px-2.5 text-ui font-medium text-ink-2 transition-colors hover:bg-desk focus-visible:outline-2 focus-visible:outline-cta',
          className,
        )}
      >
        <LogOut size={16} aria-hidden="true" className="text-ink-3" />
        Sair
      </button>
    </form>
  )
}
