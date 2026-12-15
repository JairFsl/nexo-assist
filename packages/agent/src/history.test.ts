import { describe, expect, it } from 'vitest'
import { stripAnnotations } from './history'

describe('stripAnnotations', () => {
  it('removes history notes copied by the model and keeps the reply', () => {
    const reply =
      'Coloquei prioridade alta. Confira antes de eu criar:\n[Rascunho D-382, chamado novo "VPN", Rede e VPN, prioridade Alta; situação: pendente]'
    expect(stripAnnotations(reply)).toBe('Coloquei prioridade alta. Confira antes de eu criar:')
    expect(
      stripAnnotations('[Passos: consultou seus chamados: 3 abertos] Você tem 3 chamados.'),
    ).toBe('Você tem 3 chamados.')
  })

  it('keeps ordinary brackets', () => {
    expect(stripAnnotations('Use o atalho [Ctrl+Alt+Del].')).toBe('Use o atalho [Ctrl+Alt+Del].')
  })
})
