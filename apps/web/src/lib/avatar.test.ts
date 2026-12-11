import { describe, expect, it } from 'vitest'
import { AVATAR_TONES, avatarToneFor, getInitials } from './avatar'

describe('getInitials', () => {
  it.each([
    ['Ana Souza', 'AS'],
    ['  rafael   de lima ', 'RL'],
    ['Élisa', 'É'],
    ['Élisa Prado', 'ÉP'],
    ['𝓐na Souza', '𝓐S'],
    ['', ''],
  ])('%s → %s', (name, expected) => {
    expect(getInitials(name)).toBe(expected)
  })
})

describe('avatarToneFor', () => {
  it('is deterministic for the same seed', () => {
    expect(avatarToneFor('ana.souza@nexo.com.br')).toBe(avatarToneFor('ana.souza@nexo.com.br'))
  })

  it('always returns a known tone', () => {
    for (const seed of ['a', 'bruno.tavares@nexo.com.br', '', 'çãõ']) {
      expect(AVATAR_TONES).toContain(avatarToneFor(seed))
    }
  })
})
