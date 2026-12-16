import { describe, expect, it } from 'vitest'
import { queueDeadline } from './handoff'

describe('queueDeadline', () => {
  const fridayLate = new Date('2026-12-11T20:55:00Z')

  it('moves a regular handoff after closing time to the next business morning', () => {
    expect(queueDeadline('pedido_do_funcionario', fridayLate).toISOString()).toBe(
      '2026-12-14T11:25:00.000Z',
    )
  })

  it('keeps critical cases on the clock', () => {
    expect(queueDeadline('caso_critico', fridayLate).toISOString()).toBe('2026-12-11T21:10:00.000Z')
  })
})
