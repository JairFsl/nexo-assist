import { z } from 'zod'

export const OperatingSystemSchema = z.enum(['Windows 10', 'Windows 11', 'macOS'])
export type OperatingSystem = z.infer<typeof OperatingSystemSchema>

export const EmployeeSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.email(),
  department: z.string(),
  device: z.object({ model: z.string(), os: OperatingSystemSchema }),
  passwordChangedAt: z.coerce.date(),
})
export type Employee = z.infer<typeof EmployeeSchema>

export const SUPPORT_TEAMS = ['Suporte N1', 'Suporte N2'] as const
export const SupportTeamSchema = z.enum(SUPPORT_TEAMS)
export type SupportTeam = z.infer<typeof SupportTeamSchema>

export const AnalystSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.email(),
  team: SupportTeamSchema,
})
export type Analyst = z.infer<typeof AnalystSchema>
