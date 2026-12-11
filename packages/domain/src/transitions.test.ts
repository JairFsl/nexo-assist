import { describe, expect, it } from 'vitest'
import { DAY_MS } from './business-time'
import { planReopen, planTransfer, planUpdate } from './transitions'

const at = new Date('2026-10-21T12:43:00Z')
const open = { status: 'aguardando_analista', priority: 'media' } as const

describe('planUpdate', () => {
  it('keeps the SLA running for an employee comment', () => {
    const result = planUpdate(open, { author: 'funcionario', message: 'Piorou.' }, at)
    expect(result).toEqual({
      ok: true,
      change: {
        set: { updatedAt: at },
        update: { author: 'funcionario', kind: 'comentario', message: 'Piorou.' },
      },
    })
  })

  it('restarts the SLA when the service desk answers', () => {
    const result = planUpdate(open, { author: 'analista', message: 'Verificando.' }, at)
    expect(result.ok && result.change.set.slaStartedAt).toEqual(at)
  })

  it('restarts the SLA when the priority changes, but not when it is repeated', () => {
    const raised = planUpdate(
      open,
      { author: 'agent', message: 'Equipe parada.', priority: 'critica' },
      at,
    )
    const same = planUpdate(
      open,
      { author: 'agent', message: 'Mesmo caso.', priority: 'media' },
      at,
    )
    expect(raised.ok && raised.change.set).toMatchObject({ priority: 'critica', slaStartedAt: at })
    expect(same.ok && same.change.set.slaStartedAt).toBeUndefined()
  })

  it('refuses a resolved ticket', () => {
    const result = planUpdate(
      { ...open, status: 'resolvido' },
      { author: 'agent', message: 'x' },
      at,
    )
    expect(result).toEqual({ ok: false, code: 'ticket_resolved' })
  })
})

describe('planReopen', () => {
  const resolved = (days: number) => ({
    status: 'resolvido' as const,
    resolvedAt: new Date(at.getTime() - days * DAY_MS),
  })

  it('reopens inside the window and starts a new SLA cycle', () => {
    const result = planReopen(resolved(4), { reason: 'Voltou.' }, at)
    expect(result.ok && result.change.set).toEqual({
      status: 'aguardando_analista',
      resolvedAt: null,
      updatedAt: at,
      slaStartedAt: at,
    })
  })

  it('refuses after 7 days', () => {
    expect(planReopen(resolved(10), { reason: 'Voltou.' }, at)).toEqual({
      ok: false,
      code: 'reopen_not_allowed',
    })
  })
})

describe('planTransfer', () => {
  const transfer = { team: 'Suporte N2', summary: 'Resumo.' } as const

  it('sends work in progress back to the queue of the new team', () => {
    const result = planTransfer({ status: 'em_andamento' }, transfer, at)
    expect(result.ok && result.change.set).toEqual({
      assignedTeam: 'Suporte N2',
      updatedAt: at,
      status: 'aguardando_analista',
    })
  })

  it('keeps an approved request approved and does not restart the SLA', () => {
    const result = planTransfer({ status: 'aprovado' }, transfer, at)
    expect(result.ok && result.change.set).toEqual({ assignedTeam: 'Suporte N2', updatedAt: at })
  })

  it('refuses a resolved ticket', () => {
    expect(planTransfer({ status: 'resolvido' }, transfer, at)).toEqual({
      ok: false,
      code: 'ticket_resolved',
    })
  })
})
