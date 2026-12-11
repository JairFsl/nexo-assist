export const AVATAR_TONES = ['blue', 'orange', 'violet', 'green', 'rose', 'slate', 'amber'] as const

export type AvatarTone = (typeof AVATAR_TONES)[number]

/** Returns up to two uppercase initials from a person's name (first and last word). */
export function getInitials(name: string): string {
  const words = name.normalize('NFC').trim().split(/\s+/).filter(Boolean)
  const firstChar = (word: string | undefined) => (word ? (Array.from(word)[0] ?? '') : '')
  const first = firstChar(words[0])
  const last = words.length > 1 ? firstChar(words.at(-1)) : ''
  return (first + last).toLocaleUpperCase('pt-BR')
}

/** Picks a stable avatar tone for a seed (e.g. an e-mail), so a person keeps the same color everywhere. */
export function avatarToneFor(seed: string): AvatarTone {
  let hash = 0
  for (const char of seed) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0
  return AVATAR_TONES[hash % AVATAR_TONES.length] ?? 'blue'
}
