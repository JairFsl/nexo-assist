import { describe, expect, it } from 'vitest'
import type { PenFrame } from './pen'
import { renderScreenSpec, slugify } from './specs'

describe('slugify', () => {
  it('removes accents, punctuation and dashes', () => {
    expect(slugify('Chat — Consulta e transferência (desktop)')).toBe(
      'chat-consulta-e-transferencia-desktop',
    )
  })
})

describe('renderScreenSpec', () => {
  const screen: PenFrame = {
    type: 'frame',
    id: 'root',
    name: 'Tela',
    width: 1440,
    height: 900,
    layout: 'vertical',
    gap: 12,
    padding: [8, 16],
    children: [
      {
        type: 'text',
        id: 't',
        name: 'Title',
        content: 'Entrar',
        fontFamily: '$font-display',
        fontSize: 40,
        fill: '$ink',
      },
      { type: 'icon', id: 'i', icon: 'mail', library: 'lucide', width: 16, height: 16 },
      {
        type: 'frame',
        id: 'mark',
        name: 'Mark',
        layout: 'none',
        children: [{ type: 'path', id: 'p', x: 1.5, y: 3 }],
      },
      {
        type: 'frame',
        id: 'badge',
        name: 'Badge',
        clip: true,
        stroke: '$desk',
        strokeWidth: 2,
        strokeAlignment: 'outer',
      },
      { type: 'frame', id: 'hidden', name: 'Hidden', enabled: false },
    ],
  }

  it('describes layout, typography and icons while skipping disabled nodes', () => {
    const spec = renderScreenSpec(screen)

    expect(spec).toContain('- **Tela** · col gap 12 · pad 8/16 · 1440×900')
    expect(spec).toContain('  - "Entrar" · display 40 400 · fill $ink')
    expect(spec).toContain('  - icon lucide:mail · 16×16')
    expect(spec).toContain('  - **Badge** · row · clip · stroke $desk 2 outer')
    expect(spec).toContain('    - path · at 1.5,3')
    expect(spec).not.toContain('Hidden')
  })
})
