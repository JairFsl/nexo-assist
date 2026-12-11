import { NexoMark } from '@/components/brand/nexo-mark'
import { Avatar } from '@/components/ui/avatar'
import { SignOutButton, UserIdentity } from './account'
import { SidebarNav } from './sidebar-nav'

interface EmployeeSidebarProps {
  name: string
  email: string
}

/** Employee sidebar: logo, navigation, signed-in user and Sair. */
export function EmployeeSidebar({ name, email }: EmployeeSidebarProps) {
  return (
    <aside className="flex w-[232px] shrink-0 flex-col border-r border-rule px-3.5 pt-5 pb-3.5">
      <div className="flex items-center gap-2.5 px-2">
        <NexoMark size={20} className="text-nexo-mark" />
        <span className="text-[16px] font-bold tracking-[-0.2px] text-ink">Nexo Assist</span>
      </div>
      <SidebarNav />
      <div className="mt-auto flex items-center gap-2.5 border-t border-rule px-2 pt-3.5 pb-1">
        <Avatar name={name} size="sm" tone="brand" />
        <UserIdentity name={name} email={email} />
      </div>
      <SignOutButton />
    </aside>
  )
}
