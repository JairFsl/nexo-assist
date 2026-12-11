import { readFileSync } from 'node:fs'

export type PenSize = number | 'fill_container' | (string & {})
export type PenPadding = number | [number, number] | [number, number, number, number]
export type PenStrokeWidth = number | Partial<Record<'top' | 'right' | 'bottom' | 'left', number>>

export interface PenShadow {
  type: 'shadow'
  shadowType: 'outer' | 'inner'
  color: string
  offset: { x: number; y: number }
  blur: number
}

interface PenNodeBase {
  id: string
  name?: string
  enabled?: boolean
  width?: PenSize
  height?: PenSize
  fill?: string
  stroke?: string
  strokeWidth?: PenStrokeWidth
  strokeAlignment?: 'inner' | 'outer'
  layoutPosition?: 'absolute'
  x?: number
  y?: number
}

export interface PenFrame extends PenNodeBase {
  type: 'frame'
  layout?: 'vertical' | 'none'
  gap?: number
  padding?: PenPadding
  justifyContent?: 'center' | 'end' | 'space_between'
  alignItems?: 'center' | 'end'
  cornerRadius?: number | number[]
  effect?: PenShadow | PenShadow[]
  clip?: boolean
  opacity?: number
  children?: PenNode[]
}

export interface PenText extends PenNodeBase {
  type: 'text'
  content: string
  fontFamily: string
  fontSize: number
  fontWeight?: string
  fontStyle?: 'italic'
  letterSpacing?: number
  lineHeight?: number
  textAlign?: string
  textGrowth?: 'fixed-width'
}

export interface PenIcon extends PenNodeBase {
  type: 'icon'
  icon: string
  library: string
}

export interface PenShape extends PenNodeBase {
  type: 'ellipse' | 'rectangle' | 'path'
  geometry?: string
}

export type PenNode = PenFrame | PenText | PenIcon | PenShape

export type PenVariable =
  | { type: 'color'; value: string }
  | { type: 'string'; value: string }
  | { type: 'number'; value: number }

export interface PenDocument {
  version: string
  variables: Record<string, PenVariable>
  children: PenFrame[]
}

/** Reads and parses a Pencil (.pen) prototype file. */
export function loadPenDocument(path: string): PenDocument {
  return JSON.parse(readFileSync(path, 'utf8')) as PenDocument
}

/** Collects the names of every `$variable` referenced by the document's screens. */
export function collectVariableReferences(doc: PenDocument): Set<string> {
  const references = new Set<string>()
  const visit = (value: unknown): void => {
    if (typeof value === 'string') {
      if (value.startsWith('$')) references.add(value.slice(1))
    } else if (Array.isArray(value)) {
      value.forEach(visit)
    } else if (value !== null && typeof value === 'object') {
      Object.values(value).forEach(visit)
    }
  }
  visit(doc.children)
  return references
}
