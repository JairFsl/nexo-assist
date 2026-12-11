import { randomUUID } from 'node:crypto'
import { DAY_MS, HOUR_MS, isDeskWeekend, toDeskClock, type Ticket } from '@nexo/domain'
import { deskTimeAgo } from '@nexo/domain/seed'
import type { Database } from './db/client'
import { idempotencyRecords, tickets, ticketSequences, ticketUpdates } from './db/schema'

type SeedTicket = Omit<Ticket, 'updatedAt' | 'slaStartedAt' | 'resolvedAt' | 'assignedTeam'> &
  Partial<Pick<Ticket, 'updatedAt' | 'resolvedAt' | 'assignedTeam'>> & { analystNote?: string }

const dayMonth = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  timeZone: 'UTC',
})

/** Sample tickets in every situation the agent must handle, dated relative to `now`. */
export function buildSeed(now: Date) {
  const at = (days: number, hour: number, minute = 0): Date => {
    const date = deskTimeAgo(now, { days, hour, minute })
    return isDeskWeekend(date) ? at(days + 1, hour, minute) : date
  }
  const notebookCreatedAt = at(6, 14, 20)
  const notebookSlowSince = new Date(notebookCreatedAt.getTime() - DAY_MS)

  const seedTickets: SeedTicket[] = [
    {
      id: 'INC-20311',
      type: 'INC',
      title: 'Notebook lento após atualização do Windows',
      description: `Lentidão geral desde a atualização de ${dayMonth.format(toDeskClock(notebookSlowSince))}. Reiniciar e rodar o diagnóstico da central não resolveu.`,
      category: 'hardware',
      subcategory: 'Notebook',
      priority: 'media',
      impact: 'individual',
      status: 'aguardando_analista',
      ownerId: 'ana.souza',
      createdAt: notebookCreatedAt,
    },
    {
      id: 'INC-20298',
      analystNote: 'Pedido enviado ao dono da pasta; aguardando a aprovação dele.',
      type: 'INC',
      title: 'Acesso à pasta Financeiro no SharePoint',
      description:
        'Preciso de acesso de edição à pasta Financeiro > Fechamento no SharePoint. O dono da pasta não respondeu ao pedido.',
      category: 'acesso',
      subcategory: 'SharePoint',
      priority: 'media',
      impact: 'individual',
      status: 'em_andamento',
      ownerId: 'ana.souza',
      assignedTeam: 'Suporte N1',
      createdAt: at(8, 10, 5),
      updatedAt: at(1, 16, 30),
    },
    {
      id: 'REQ-10442',
      analystNote: 'Requisição aprovada. Monitor separado para envio.',
      type: 'REQ',
      title: 'Segundo monitor para home office',
      description: 'Solicito um segundo monitor para o home office. Meu gestor já aprovou.',
      category: 'hardware',
      subcategory: 'Monitor',
      priority: 'baixa',
      impact: 'individual',
      status: 'aprovado',
      ownerId: 'ana.souza',
      assignedTeam: 'Suporte N1',
      createdAt: at(12, 9, 30),
      updatedAt: at(4, 11),
    },
    {
      id: 'INC-19877',
      analystNote: 'Conta reconfigurada no app; a sincronização voltou ao normal.',
      type: 'INC',
      title: 'Outlook não sincroniza no celular',
      description: 'Os e-mails pararam de chegar no Outlook do celular. No notebook está normal.',
      category: 'email',
      subcategory: 'Outlook',
      priority: 'media',
      impact: 'individual',
      status: 'resolvido',
      ownerId: 'ana.souza',
      createdAt: at(9, 9, 10),
      resolvedAt: at(3, 15),
    },
    {
      id: 'INC-19410',
      analystNote: 'Senha redefinida por telefone, com confirmação de identidade.',
      type: 'INC',
      title: 'Troca de senha da rede',
      description: 'A senha da rede expirou e o link de redefinição não chegou.',
      category: 'acesso',
      subcategory: 'Senha',
      priority: 'alta',
      impact: 'individual',
      status: 'resolvido',
      ownerId: 'ana.souza',
      createdAt: at(102, 8, 40),
      resolvedAt: at(102, 10, 15),
    },
    {
      id: 'INC-20150',
      analystNote: 'Usuário desbloqueado no SAP.',
      type: 'INC',
      title: 'Senha do SAP bloqueada',
      description: 'O SAP bloqueou meu usuário depois de três tentativas de login.',
      category: 'acesso',
      subcategory: 'SAP',
      priority: 'media',
      impact: 'individual',
      status: 'resolvido',
      ownerId: 'carla.mendes',
      createdAt: at(6, 9, 20),
      resolvedAt: at(4, 17, 10),
    },
    {
      id: 'INC-20044',
      analystNote: 'Fila da impressora reiniciada e driver atualizado.',
      type: 'INC',
      title: 'Impressora do 3º andar não imprime',
      description:
        'A impressora do 3º andar mostra "fila pausada" para toda a equipe de Operações.',
      category: 'hardware',
      subcategory: 'Impressora',
      priority: 'media',
      impact: 'equipe',
      status: 'resolvido',
      ownerId: 'bruno.tavares',
      createdAt: at(11, 9),
      resolvedAt: at(10, 11, 30),
    },
    {
      id: 'REQ-10458',
      type: 'REQ',
      title: 'Licença do Figma',
      description: 'Preciso de uma licença do Figma para as peças da campanha de novembro.',
      category: 'software',
      subcategory: 'Figma',
      priority: 'baixa',
      impact: 'individual',
      status: 'aguardando_analista',
      ownerId: 'diego.ramos',
      createdAt: at(2, 15),
    },
    {
      id: 'INC-20519',
      type: 'INC',
      title: 'Teclado do notebook com teclas falhando',
      description: 'As teclas A e S do notebook só funcionam com muita força.',
      category: 'hardware',
      subcategory: 'Notebook',
      priority: 'media',
      impact: 'individual',
      status: 'aguardando_analista',
      ownerId: 'elisa.prado',
      createdAt: new Date(now.getTime() - 2 * HOUR_MS),
    },
  ]

  const rows = seedTickets.map(
    ({ assignedTeam = null, resolvedAt = null, analystNote: _, ...ticket }) => {
      const updatedAt = ticket.updatedAt ?? resolvedAt ?? ticket.createdAt
      return { ...ticket, assignedTeam, resolvedAt, updatedAt, slaStartedAt: updatedAt }
    },
  )
  const updates = seedTickets.flatMap(({ id, analystNote, updatedAt, resolvedAt }) =>
    analystNote
      ? [
          {
            id: randomUUID(),
            ticketId: id,
            author: 'analista' as const,
            kind: 'comentario' as const,
            message: analystNote,
            createdAt: updatedAt ?? resolvedAt ?? now,
          },
        ]
      : [],
  )

  return { tickets: rows, updates }
}

/** Replaces all ticket data with the sample data. */
export async function seedDatabase(db: Database, now = new Date()) {
  const seed = buildSeed(now)
  const lastNumber = (type: Ticket['type']) =>
    Math.max(...seed.tickets.filter((t) => t.type === type).map((t) => Number(t.id.slice(4))))

  await db.transaction(async (tx) => {
    await tx.delete(idempotencyRecords)
    await tx.delete(ticketUpdates)
    await tx.delete(tickets)
    await tx.delete(ticketSequences)
    await tx.insert(tickets).values(seed.tickets)
    await tx.insert(ticketUpdates).values(seed.updates)
    await tx.insert(ticketSequences).values([
      { type: 'INC', lastNumber: lastNumber('INC') },
      { type: 'REQ', lastNumber: lastNumber('REQ') },
    ])
  })
  return seed
}
