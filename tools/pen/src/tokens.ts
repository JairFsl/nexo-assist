import { collectVariableReferences, type PenDocument } from './pen'

const HEADER =
  '/* Gerado por `pnpm design:tokens` a partir de docs/nexo.pen. Não edite manualmente. */'

const HEX_COLOR = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i

function resolveColor(doc: PenDocument, name: string, seen = new Set<string>()): string {
  const variable = doc.variables[name]
  if (variable?.type !== 'color') throw new Error(`Variável de cor inexistente: $${name}`)
  if (seen.has(name)) throw new Error(`Referência circular em $${name}`)
  seen.add(name)

  const value: unknown = variable.value
  if (typeof value === 'string' && value.startsWith('$')) {
    return resolveColor(doc, value.slice(1), seen)
  }
  if (typeof value !== 'string' || !HEX_COLOR.test(value)) {
    throw new Error(`Valor de cor não suportado em $${name}: ${JSON.stringify(value)}`)
  }
  return value.toUpperCase()
}

/** Converts the color variables referenced by the prototype screens into a Tailwind v4 `@theme` block. */
export function renderTokensCss(doc: PenDocument): string {
  const references = collectVariableReferences(doc)
  const lines = Object.entries(doc.variables)
    .filter(([name, variable]) => variable.type === 'color' && references.has(name))
    .map(([name]) => `  --color-${name}: ${resolveColor(doc, name)};`)

  return `${HEADER}\n@theme {\n${lines.join('\n')}\n}\n`
}
