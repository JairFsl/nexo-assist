import type { PenFrame, PenNode, PenPadding, PenShadow } from './pen'

const JUSTIFY: Record<NonNullable<PenFrame['justifyContent']>, string> = {
  center: 'justify-center',
  end: 'justify-end',
  space_between: 'justify-between',
}

function formatSize(width: PenNode['width'], height: PenNode['height']): string | undefined {
  if (width === undefined && height === undefined) return undefined
  const format = (value: PenNode['width']) =>
    value === undefined ? 'auto' : value === 'fill_container' ? 'fill' : String(value)
  return `${format(width)}×${format(height)}`
}

function formatPadding(padding: PenPadding): string {
  return `pad ${Array.isArray(padding) ? padding.join('/') : padding}`
}

function formatStroke(node: PenNode & { stroke: string }): string {
  const { stroke, strokeWidth, strokeAlignment } = node
  const alignment = strokeAlignment ? ` ${strokeAlignment}` : ''
  if (strokeWidth === undefined || typeof strokeWidth === 'number') {
    return `stroke ${stroke} ${strokeWidth ?? 1}${alignment}`
  }
  const sides = Object.entries(strokeWidth).map(([side, value]) => `${side} ${value}`)
  return `stroke ${stroke} (${sides.join(', ')})${alignment}`
}

function formatShadow(effect: PenShadow | PenShadow[]): string {
  const shadows = Array.isArray(effect) ? effect : [effect]
  return shadows
    .map((shadow) => `shadow ${shadow.offset.x} ${shadow.offset.y} ${shadow.blur} ${shadow.color}`)
    .join(' + ')
}

function describeFrame(node: PenFrame): string[] {
  const parts: string[] = []
  const direction = node.layout === 'vertical' ? 'col' : node.layout === 'none' ? 'absolute' : 'row'
  parts.push(node.gap === undefined ? direction : `${direction} gap ${node.gap}`)
  if (node.padding !== undefined) parts.push(formatPadding(node.padding))
  if (node.justifyContent) parts.push(JUSTIFY[node.justifyContent])
  if (node.alignItems) parts.push(`items-${node.alignItems}`)
  if (node.cornerRadius !== undefined) {
    const radius = node.cornerRadius
    parts.push(`radius ${Array.isArray(radius) ? radius.join('/') : radius}`)
  }
  if (node.effect) parts.push(formatShadow(node.effect))
  if (node.opacity !== undefined) parts.push(`opacity ${node.opacity}`)
  if (node.clip) parts.push('clip')
  return parts
}

function describeNode(node: PenNode, absolute: boolean): string {
  const parts: string[] = []

  switch (node.type) {
    case 'frame':
      parts.push(`**${node.name ?? 'frame'}**`, ...describeFrame(node))
      break
    case 'text': {
      const font = node.fontFamily.replace('$font-', '')
      const extras = [
        node.fontWeight && node.fontWeight !== 'normal' ? node.fontWeight : '400',
        node.lineHeight ? `lh ${node.lineHeight}` : undefined,
        node.letterSpacing ? `ls ${node.letterSpacing}` : undefined,
        node.fontStyle,
        node.textAlign ? `align ${node.textAlign}` : undefined,
      ].filter(Boolean)
      parts.push(JSON.stringify(node.content), `${font} ${node.fontSize} ${extras.join(' ')}`)
      break
    }
    case 'icon':
      parts.push(`icon ${node.library}:${node.icon}`)
      break
    default:
      parts.push(node.type)
  }

  const size = formatSize(node.width, node.height)
  if (size) parts.push(size)
  if (node.fill) parts.push(`fill ${node.fill}`)
  if (node.stroke) parts.push(formatStroke({ ...node, stroke: node.stroke }))
  if (absolute) parts.push(`at ${node.x ?? 0},${node.y ?? 0}`)

  return parts.join(' · ')
}

function renderTree(node: PenNode, depth: number, lines: string[], inAbsoluteParent = false): void {
  if (node.enabled === false) return
  const absolute = inAbsoluteParent || node.layoutPosition === 'absolute'
  lines.push(`${'  '.repeat(depth)}- ${describeNode(node, absolute)}`)
  if (node.type === 'frame') {
    for (const child of node.children ?? []) {
      renderTree(child, depth + 1, lines, node.layout === 'none')
    }
  }
}

/** Renders one prototype screen as an indented Markdown outline with every layout measure. */
export function renderScreenSpec(screen: PenFrame): string {
  const lines = [
    `# ${screen.name ?? screen.id}`,
    '',
    'Gerado por `pnpm design:specs` a partir de docs/nexo.pen. Medidas em px; `row`/`col` = flex.',
    '',
  ]
  renderTree(screen, 0, lines)
  return `${lines.join('\n')}\n`
}

/** Turns a screen name into a file-system friendly slug. */
export function slugify(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}
