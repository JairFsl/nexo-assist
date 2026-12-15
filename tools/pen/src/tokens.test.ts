import { existsSync, readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { collectVariableReferences, loadPenDocument, type PenDocument } from './pen'
import { paths } from './paths'
import { renderTokensCss } from './tokens'

function loadPrototype() {
  const doc = loadPenDocument(paths.penFile)
  return {
    css: renderTokensCss(doc),
    references: collectVariableReferences(doc),
    colors: Object.entries(doc.variables).filter(([, variable]) => variable.type === 'color'),
  }
}

describe.skipIf(!existsSync(paths.penFile))('renderTokensCss with the prototype', () => {
  let prototype: ReturnType<typeof loadPrototype>
  beforeAll(() => {
    prototype = loadPrototype()
  })

  it('emits every color variable referenced by the screens', () => {
    const { css, references, colors } = prototype
    const referenced = colors.filter(([name]) => references.has(name))

    expect(referenced.length).toBeGreaterThan(0)
    for (const [name, variable] of referenced) {
      expect(css).toContain(`--color-${name}: ${String(variable.value).toUpperCase()};`)
    }
  })

  it('omits variables that no screen uses, including the unused radius scale', () => {
    const { css, references, colors } = prototype
    for (const [name] of colors.filter(([name]) => !references.has(name))) {
      expect(css).not.toContain(`--color-${name}:`)
    }
    expect(css).not.toContain('--radius-')
  })

  it('keeps the committed tokens.css in sync with docs/nexo.pen', () => {
    expect(readFileSync(paths.tokensCss, 'utf8')).toBe(prototype.css)
  })
})

describe('renderTokensCss', () => {
  it('resolves color aliases and rejects unsupported values', () => {
    const aliased: PenDocument = {
      version: '2.0',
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
})
