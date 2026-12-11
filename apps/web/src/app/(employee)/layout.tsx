import type { ReactNode } from 'react'
import { EmployeeSidebar } from '@/components/shell/employee-sidebar'
import { requireEmployee } from '@/server/auth'

export default async function EmployeeLayout({ children }: { children: ReactNode }) {
  const employee = await requireEmployee()

  return (
    <div className="flex h-screen overflow-hidden">
      <EmployeeSidebar name={employee.name} email={employee.email} />
      <div className="flex min-w-0 flex-1 flex-col">{children}</div>
    </div>
  )
}
