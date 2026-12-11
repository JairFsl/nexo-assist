import { DAY_MS, fromDeskClock, toDeskClock } from '../business-time'
import type { Analyst, Employee } from '../people'

export interface DeskTimeAgo {
  days: number
  hour: number
  minute?: number
}

/** Instant `days` before `now` at the given desk wall-clock hour; keeps seed dates relative. */
export function deskTimeAgo(now: Date, { days, hour, minute = 0 }: DeskTimeAgo): Date {
  const day = toDeskClock(new Date(now.getTime() - days * DAY_MS))
  return fromDeskClock(
    new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), hour, minute)),
  )
}

const daysAgo = (now: Date, days: number) => new Date(now.getTime() - days * DAY_MS)

/** Sample employees; any password is accepted for them at login. */
export function seedEmployees(now: Date): Employee[] {
  const employee = (
    id: string,
    name: string,
    department: string,
    os: Employee['device']['os'],
    passwordAgeDays: number,
  ): Employee => ({
    id,
    name,
    email: `${id}@nexo.com.br`,
    department,
    device: { model: os === 'macOS' ? 'MacBook Air' : 'Dell Latitude 5440', os },
    passwordChangedAt: daysAgo(now, passwordAgeDays),
  })

  return [
    employee('ana.souza', 'Ana Souza', 'Financeiro', 'Windows 11', 42),
    employee('carla.mendes', 'Carla Mendes', 'Comercial', 'Windows 10', 15),
    employee('bruno.tavares', 'Bruno Tavares', 'Operações', 'Windows 11', 80),
    employee('diego.ramos', 'Diego Ramos', 'Marketing', 'macOS', 7),
    employee('elisa.prado', 'Elisa Prado', 'Recursos Humanos', 'Windows 10', 30),
    employee('fabio.nunes', 'Fábio Nunes', 'Jurídico', 'Windows 11', 55),
    employee('gabriela.rocha', 'Gabriela Rocha', 'Logística', 'Windows 10', 21),
  ]
}

/** Sample service desk analysts. */
export function seedAnalysts(): Analyst[] {
  return [
    {
      id: 'rafael.lima',
      name: 'Rafael Lima',
      email: 'rafael.lima@nexo.com.br',
      team: 'Suporte N2',
    },
    {
      id: 'juliana.costa',
      name: 'Juliana Costa',
      email: 'juliana.costa@nexo.com.br',
      team: 'Suporte N1',
    },
  ]
}
