import type { Category, Ticket } from './ticket'

const STOPWORDS = new Set(
  (
    'a o as os um uma uns umas de da do das dos em na no nas nos por para pra com sem ' +
    'e ou que se ja nao mais muito meu minha meus minhas seu sua seus suas esta este isso ' +
    'ele ela eles elas eu voce aqui ali desde ontem hoje agora quando como ao aos esta estou ' +
    'tem tenho ter foi ser sobre ainda depois antes essa esse isto aquela aquele aquilo'
  ).split(' '),
)

const PLURAL_ENDINGS: readonly (readonly [string, string])[] = [
  ['oes', 'ao'],
  ['aes', 'ao'],
  ['ais', 'al'],
  ['eis', 'el'],
  ['res', 'r'],
  ['zes', 'z'],
  ['s', ''],
]

function singular(word: string): string {
  if (word.length <= 4) return word
  for (const [plural, replacement] of PLURAL_ENDINGS) {
    if (word.endsWith(plural)) return word.slice(0, -plural.length) + replacement
  }
  return word
}

/** Normalizes Portuguese text into comparable terms (no accents, stopwords or plurals). */
export function tokenize(text: string): Set<string> {
  const terms = new Set<string>()
  const words = text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
  for (const word of words) {
    if (word.length < 3 && !/^\d+$/.test(word)) continue
    const term = singular(word)
    if (STOPWORDS.has(word) || STOPWORDS.has(term)) continue
    terms.add(term)
  }
  return terms
}

export const SIMILARITY_THRESHOLD = 0.35
const MIN_SHARED_TERMS = 2
const SAME_CATEGORY_BONUS = 0.15

export interface SimilarityQuery {
  text: string
  category?: Category | undefined
}

export interface SimilarTicket<T> {
  ticket: T
  score: number
}

/** Ranks tickets (sharing at least two terms) that look like the same problem; candidates for the agent to confirm. */
export function findSimilarTickets<T extends Pick<Ticket, 'title' | 'description' | 'category'>>(
  query: SimilarityQuery,
  tickets: readonly T[],
  threshold = SIMILARITY_THRESHOLD,
): SimilarTicket<T>[] {
  const queryTerms = tokenize(query.text)
  if (queryTerms.size === 0) return []

  const matches: SimilarTicket<T>[] = []
  for (const ticket of tickets) {
    const ticketTerms = tokenize(`${ticket.title} ${ticket.description}`)
    let shared = 0
    for (const term of queryTerms) if (ticketTerms.has(term)) shared++
    const overlap = shared / Math.min(queryTerms.size, ticketTerms.size || 1)
    const score = overlap + (query.category === ticket.category ? SAME_CATEGORY_BONUS : 0)
    if (shared >= MIN_SHARED_TERMS && score >= threshold) matches.push({ ticket, score })
  }
  return matches.sort((a, b) => b.score - a.score)
}
