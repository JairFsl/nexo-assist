import { describe, expect, it } from 'vitest'
import { normalizeSubcategory } from './subcategory'

describe('normalizeSubcategory', () => {
  it('fixes the spelling of known subcategories', () => {
    expect(normalizeSubcategory('conexao')).toBe('Conexão')
    expect(normalizeSubcategory(' vpn ')).toBe('VPN')
    expect(normalizeSubcategory('wifi')).toBe('Wi-Fi')
    expect(normalizeSubcategory('Share Point')).toBe('SharePoint')
  })

  it('capitalizes unknown ones and drops empty values', () => {
    expect(normalizeSubcategory('scanner de mesa')).toBe('Scanner de mesa')
    expect(normalizeSubcategory('  ')).toBeNull()
    expect(normalizeSubcategory(null)).toBeNull()
  })
})
