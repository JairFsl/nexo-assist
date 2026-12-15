import { TicketServiceUnavailableError } from '@nexo/tickets-client'
import { describe, expect, it } from 'vitest'
import { LEGACY_UNAVAILABLE, TurnClosedError, TurnRecorder } from './turn'

const spec = { tool: 'teste', label: 'consultou' }

describe('TurnRecorder', () => {
  it('records each step with its retries and a legacy outage as an error step', async () => {
    const recorder = new TurnRecorder()
    const value = await recorder.step(spec, (onRetry) => {
      onRetry()
      return Promise.resolve({ output: 'ok', rule: 'prazo' as const, result: 42 })
    })
    const down = await recorder.step(spec, () =>
      Promise.reject(new TicketServiceUnavailableError(5)),
    )

    expect(value).toBe(42)
    expect(down).toBe(LEGACY_UNAVAILABLE)
    expect(recorder.steps.map(({ status, retries }) => ({ status, retries }))).toEqual([
      { status: 'ok', retries: 1 },
      { status: 'erro', retries: 0 },
    ])
    expect(recorder.legacyFailed).toBe(true)
    expect([...recorder.rules]).toEqual(['prazo'])
  })

  it('refuses steps once the turn is closed', async () => {
    const recorder = new TurnRecorder()
    recorder.closed = true
    await expect(
      recorder.step(spec, () => Promise.resolve({ output: 'tarde', result: null })),
    ).rejects.toThrow(TurnClosedError)
  })

  it('records synchronous rule steps with their rule', () => {
    const recorder = new TurnRecorder()
    recorder.note(spec, { output: 'Alta: há um compromisso no mesmo dia', rule: 'prioridade' })
    expect(recorder.steps[0]).toMatchObject({ status: 'ok', retries: 0, rule: 'prioridade' })
    expect(recorder.rules.has('prioridade')).toBe(true)
  })
})
