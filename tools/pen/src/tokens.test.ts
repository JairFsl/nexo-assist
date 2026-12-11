import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { collectVariableReferences, loadPenDocument, type PenDocument } from './pen'
import { paths } from './paths'
import { renderTokensCss } from './tokens'

describe('renderTokensCss', () => {
  const doc = loadPenDocument(paths.penFile)
  const css = renderTokensCss(doc)
  const references = collectVariableReferences(doc)
  const colors = Object.entries(doc.variables).filter(([, variable]) => variable.type === 'color')

  it('emits every color variable referenced by the screens', () => {
    const referenced = colors.filter(([name]) => references.has(name))

    expect(referenced.length).toBeGreaterThan(0)
    for (const [name, variable] of referenced) {
      expect(css).toContain(`--color-${name}: ${String(variable.value).toUpperCase()};`)
    }
  })

  it('omits variables that no screen uses, including the unused radius scale', () => {
    for (const [name] of colors.filter(([name]) => !references.has(name))) {
      expect(css).not.toContain(`--color-${name}:`)
    }
    expect(css).not.toContain('--radius-')
  })

  it('resolves color aliases and rejects unsupported values', () => {
    const aliased: PenDocument = {
      version: doc.version,
      variables: {
        base: { type: 'color', value: '#0062c4' },
        alias: { type: 'color', value: '$base' },
        broken: { type: 'color', value: 'rgb(0 0 0)' },
      },
      children: [{ type: 'frame', id: 'f', fill: '$alias' }],
    }

    expect(renderTokensCss(aliased)).toContain('--color-alias: #0062C4;')
    expect(() =>
      renderTokensCss({ ...aliased, children: [{ type: 'frame', id: 'f', fill: '$broken' }] }),
    ).toThrow('Valor de cor não suportado')
  })

  it('keeps the committed tokens.css in sync with docs/nexo.pen', () => {
    expect(readFileSync(paths.tokensCss, 'utf8')).toBe(css)
  })
})
