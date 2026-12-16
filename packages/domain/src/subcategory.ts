const KNOWN = [
  'Acesso',
  'Certificado',
  'Conexão',
  'E-mail',
  'Excel',
  'Figma',
  'Impressora',
  'Licença',
  'Monitor',
  'Mouse',
  'Notebook',
  'Office',
  'Outlook',
  'Rede',
  'SAP',
  'Senha',
  'SharePoint',
  'Teams',
  'Teclado',
  'VPN',
  'Wi-Fi',
  'Windows',
] as const

const keyOf = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^a-z0-9]/gi, '')
    .toLowerCase()

const BY_KEY = new Map<string, string>(KNOWN.map((name) => [keyOf(name), name]))

/** Subcategory in the desk's spelling: known names fixed ("conexao" → "Conexão", "vpn" → "VPN"), others capitalized. */
export function normalizeSubcategory(text: string | null): string | null {
  const trimmed = text?.trim()
  if (!trimmed) return null
  return (
    BY_KEY.get(keyOf(trimmed)) ??
    `${trimmed.charAt(0).toLocaleUpperCase('pt-BR')}${trimmed.slice(1)}`
  )
}
