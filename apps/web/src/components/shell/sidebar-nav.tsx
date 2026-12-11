'use client'

import { MessageSquare, UserRound, type LucideIcon } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/cn'
import { isPathUnder } from '@/lib/routes'

const NAV: readonly { href: '/atendimento' | '/perfil'; label: string; icon: LucideIcon }[] = [
  { href: '/atendimento', label: 'Atendimento', icon: MessageSquare },
  { href: '/perfil', label: 'Meu perfil', icon: UserRound },
]

/** Employee navigation links, highlighting the current area. */
export function SidebarNav() {
  const pathname = usePathname()

  return (
    <nav aria-label="Principal" className="mt-[22px] flex flex-col gap-0.5">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = isPathUnder(pathname, href)
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-ui transition-colors focus-visible:outline-2 focus-visible:outline-cta',
              active
                ? 'bg-primary-soft font-semibold text-primary-text'
                : 'font-medium text-ink-2 hover:bg-desk',
            )}
          >
            <Icon size={16} aria-hidden="true" className={active ? undefined : 'text-ink-3'} />
            {label}
          </Link>
        )
      })}
    </nav>
  )
}
