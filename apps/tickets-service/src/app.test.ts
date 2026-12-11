import {
  HOUR_MS,
  TicketDetailSchema,
  TicketListSchema,
  TicketSchema,
  ticketSla,
} from '@nexo/domain'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createTestService, NOW, TEST_TOKEN, VPN_TICKET } from './test-utils'

let service: Awaited<ReturnType<typeof createTestService>>

beforeEach(async () => {
  service = await createTestService()
})
afterEach(() => {
  service.close()
})

async function listTickets(employeeId: string) {
  const response = await service.request(`/employees/${employeeId}/tickets`)
  return TicketListSchema.parse(await response.json()).tickets
}

describe('authentication', () => {
  it('serves the health check without a token', async () => {
    const response = await service.app.request('/health')
    expect(response.status).toBe(200)
  })

  it('rejects requests without the service token', async () => {
    const response = await service.app.request('/employees/ana.souza/tickets')
    expect(response.status).toBe(401)
  })

  it('rejects a wrong token', async () => {
    const response = await service.request('/employees/ana.souza/tickets', {
      headers: { authorization: `Bearer ${TEST_TOKEN}x` },
    })
    expect(response.status).toBe(401)
  })
})

describe('reading tickets', () => {
  it('lists only the employee tickets, newest first', async () => {
    const tickets = await listTickets('ana.souza')
    expect(tickets.map((ticket) => ticket.id)).toEqual([
      'INC-20311',
      'INC-20298',
      'INC-19877',
      'REQ-10442',
      'INC-19410',
    ])
    expect(tickets.every((ticket) => ticket.ownerId === 'ana.souza')).toBe(true)
  })

  it('returns the ticket with its update history', async () => {
    const response = await service.request('/employees/ana.souza/tickets/INC-20298')
    const ticket = TicketDetailSchema.parse(await response.json())
    expect(ticket.status).toBe('em_andamento')
    expect(ticket.updates).toHaveLength(1)
    expect(ticket.updates[0]?.author).toBe('analista')
  })

  it('seeds tickets in every situation: overdue, on time, approved and resolved', async () => {
    const byId = new Map((await listTickets('ana.souza')).map((ticket) => [ticket.id, ticket]))
    const sla = (id: string) => {
      const ticket = byId.get(id)
      if (!ticket) throw new Error(`missing ${id}`)
      return ticketSla(ticket, NOW)
    }
    expect(sla('INC-20311')?.overdue).toBe(true)
    expect(sla('INC-20298')?.overdue).toBe(false)
    expect(sla('REQ-10442')?.overdue).toBe(false)
    expect(sla('INC-19877')).toBeNull()
  })
})

describe('privacy', () => {
  it("answers 404 for another employee's ticket, as if it did not exist", async () => {
    const response = await service.request('/employees/ana.souza/tickets/INC-20150')
    expect(response.status).toBe(404)
    expect(await response.json()).toEqual({ error: 'ticket_not_found' })
  })

  it.each([
    ['updates', { author: 'agent', message: 'Tentando atualizar.' }],
    ['reopen', { reason: 'Voltou a acontecer.' }],
    ['transfer', { team: 'Suporte N2', summary: 'Resumo.' }],
  ])("refuses to %s another employee's ticket", async (action, json) => {
    const response = await service.request(`/employees/ana.souza/tickets/INC-20150/${action}`, {
      json,
      key: `privacy-${action}`,
    })
    expect(response.status).toBe(404)
  })
})

describe('creating tickets', () => {
  it('creates the ticket with the next number and starts the SLA clock', async () => {
    const response = await service.request('/employees/ana.souza/tickets', {
      json: VPN_TICKET,
      key: 'draft-381',
    })
    expect(response.status).toBe(201)
    const ticket = TicketSchema.parse(await response.json())
    expect(ticket).toMatchObject({
      id: 'INC-20520',
      status: 'aguardando_analista',
      ownerId: 'ana.souza',
      subcategory: null,
      slaStartedAt: NOW,
    })
    expect(ticketSla(ticket, NOW)?.dueAt).toEqual(new Date('2026-10-21T16:43:00Z'))
  })

  it('numbers requests separately from incidents', async () => {
    const response = await service.request('/employees/ana.souza/tickets', {
      json: { ...VPN_TICKET, type: 'REQ', title: 'Novo mouse', priority: 'baixa' },
      key: 'draft-req',
    })
    expect(TicketSchema.parse(await response.json()).id).toBe('REQ-10459')
  })

  it('replays the same response for a repeated idempotency key', async () => {
    const first = await service.request('/employees/ana.souza/tickets', {
      json: VPN_TICKET,
      key: 'draft-381',
    })
    const second = await service.request('/employees/ana.souza/tickets', {
      json: VPN_TICKET,
      key: 'draft-381',
    })
    expect(second.status).toBe(201)
    expect(second.headers.get('idempotent-replayed')).toBe('true')
    expect(await second.json()).toEqual(await first.json())
    expect(await listTickets('ana.souza')).toHaveLength(6)
  })

  it('rejects reusing an idempotency key for a different request', async () => {
    await service.request('/employees/ana.souza/tickets', { json: VPN_TICKET, key: 'draft-381' })
    const response = await service.request('/employees/ana.souza/tickets', {
      json: { ...VPN_TICKET, title: 'Outro problema' },
      key: 'draft-381',
    })
    expect(response.status).toBe(422)
  })

  it('scopes idempotency keys per employee', async () => {
    await service.request('/employees/ana.souza/tickets', { json: VPN_TICKET, key: 'draft-381' })
    const response = await service.request('/employees/carla.mendes/tickets', {
      json: VPN_TICKET,
      key: 'draft-381',
    })
    expect(response.status).toBe(201)
    expect(TicketSchema.parse(await response.json()).ownerId).toBe('carla.mendes')
  })

  it('forgets idempotency keys after 24 hours', async () => {
    let now = NOW
    service.close()
    service = await createTestService({ clock: () => now })
    await service.request('/employees/ana.souza/tickets', { json: VPN_TICKET, key: 'draft-381' })
    now = new Date(NOW.getTime() + 25 * HOUR_MS)
    const response = await service.request('/employees/ana.souza/tickets', {
      json: { ...VPN_TICKET, title: 'Outro problema' },
      key: 'draft-381',
    })
    expect(response.status).toBe(201)
  })

  it('requires an idempotency key', async () => {
    const response = await service.request('/employees/ana.souza/tickets', { json: VPN_TICKET })
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'idempotency_key_required' })
  })

  it('answers malformed JSON with the same error shape', async () => {
    const response = await service.request('/employees/ana.souza/tickets', {
      method: 'POST',
      body: '{bad',
      key: 'malformed-json',
    })
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'invalid_request' })
  })

  it('validates the body', async () => {
    const response = await service.request('/employees/ana.souza/tickets', {
      json: { ...VPN_TICKET, category: 'rh', title: ' ' },
      key: 'invalid-body',
    })
    expect(response.status).toBe(400)
    const body = (await response.json()) as { issues: { fieldErrors: Record<string, unknown> } }
    expect(Object.keys(body.issues.fieldErrors).sort()).toEqual(['category', 'title'])
  })
})

describe('updating tickets', () => {
  it('appends a comment from the employee without restarting the SLA', async () => {
    const response = await service.request('/employees/ana.souza/tickets/INC-20311/updates', {
      json: { author: 'funcionario', message: 'Agora trava ao abrir o Excel também.' },
      key: 'update-1',
    })
    const ticket = TicketDetailSchema.parse(await response.json())
    expect(ticket.updates.at(-1)).toMatchObject({ author: 'funcionario', kind: 'comentario' })
    expect(ticket.updatedAt).toEqual(NOW)
    expect(ticketSla(ticket, NOW)?.overdue).toBe(true)
  })

  it('restarts the SLA when the priority changes', async () => {
    const response = await service.request('/employees/ana.souza/tickets/INC-20311/updates', {
      json: {
        author: 'agent',
        message: 'Parou para toda a equipe.',
        priority: 'critica',
        impact: 'equipe',
      },
      key: 'update-2',
    })
    const ticket = TicketDetailSchema.parse(await response.json())
    expect(ticket).toMatchObject({ priority: 'critica', impact: 'equipe', slaStartedAt: NOW })
    expect(ticketSla(ticket, NOW)?.overdue).toBe(false)
  })

  it('refuses to update a resolved ticket', async () => {
    const response = await service.request('/employees/ana.souza/tickets/INC-19877/updates', {
      json: { author: 'agent', message: 'Voltou a acontecer.' },
      key: 'update-3',
    })
    expect(response.status).toBe(409)
    expect(await response.json()).toEqual({ error: 'ticket_resolved' })
  })
})

describe('reopening tickets', () => {
  it('reopens a ticket resolved 4 days ago', async () => {
    const response = await service.request('/employees/carla.mendes/tickets/INC-20150/reopen', {
      json: { reason: 'O SAP bloqueou de novo.' },
      key: 'reopen-1',
    })
    const ticket = TicketDetailSchema.parse(await response.json())
    expect(ticket).toMatchObject({
      status: 'aguardando_analista',
      resolvedAt: null,
      slaStartedAt: NOW,
    })
    expect(ticket.updates.at(-1)).toMatchObject({
      kind: 'reabertura',
      message: 'O SAP bloqueou de novo.',
    })
  })

  it('lets Ana reopen her Outlook ticket, resolved within the window', async () => {
    const response = await service.request('/employees/ana.souza/tickets/INC-19877/reopen', {
      json: { reason: 'Parou de sincronizar de novo.' },
      key: 'reopen-outlook',
    })
    expect(response.status).toBe(200)
  })

  it('refuses to reopen a ticket resolved 10 days ago', async () => {
    const response = await service.request('/employees/bruno.tavares/tickets/INC-20044/reopen', {
      json: { reason: 'Parou de novo.' },
      key: 'reopen-2',
    })
    expect(response.status).toBe(409)
    expect(await response.json()).toEqual({ error: 'reopen_not_allowed' })
  })
})

describe('transferring tickets', () => {
  it('assigns the team and records the case summary', async () => {
    const response = await service.request('/employees/ana.souza/tickets/INC-20311/transfer', {
      json: {
        team: 'Suporte N2',
        summary: 'Notebook lento há 6 dias, prazo vencido; pediu analista.',
      },
      key: 'transfer-1',
    })
    const ticket = TicketDetailSchema.parse(await response.json())
    expect(ticket).toMatchObject({ assignedTeam: 'Suporte N2', status: 'aguardando_analista' })
    expect(ticket.updates.at(-1)).toMatchObject({ author: 'agent', kind: 'transferencia' })
  })

  it('puts a ticket in progress back in the queue of the new team', async () => {
    const response = await service.request('/employees/ana.souza/tickets/INC-20298/transfer', {
      json: { team: 'Suporte N2', summary: 'Dono da pasta não responde.' },
      key: 'transfer-2',
    })
    expect(TicketDetailSchema.parse(await response.json()).status).toBe('aguardando_analista')
  })

  it('keeps an approved request approved', async () => {
    const response = await service.request('/employees/ana.souza/tickets/REQ-10442/transfer', {
      json: { team: 'Suporte N2', summary: 'Entrega do monitor atrasada.' },
      key: 'transfer-3',
    })
    expect(TicketDetailSchema.parse(await response.json()).status).toBe('aprovado')
  })
})
