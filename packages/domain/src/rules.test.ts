import { describe, expect, it } from 'vitest'
import { DAY_MS } from './business-time'
import { classifyPriority } from './priority'
import { canReopen } from './reopen'
import { deskTimeAgo } from './seed'
import { findSimilarTickets, tokenize } from './similarity'
import { TicketIdSchema, type Category } from './ticket'

describe('classifyPriority', () => {
  it.each([
    [
      { type: 'INC', impact: 'equipe', severity: 'parado', commitmentToday: false },
      'critica',
      'parado_coletivo',
    ],
    [
      { type: 'INC', impact: 'empresa', severity: 'parado', commitmentToday: true },
      'critica',
      'parado_coletivo',
    ],
    [
      { type: 'INC', impact: 'individual', severity: 'parado', commitmentToday: true },
      'alta',
      'compromisso_mesmo_dia',
    ],
    [
      { type: 'INC', impact: 'individual', severity: 'parado', commitmentToday: false },
      'alta',
      'impede_trabalho',
    ],
    [
      { type: 'REQ', impact: 'individual', severity: 'sem_urgencia', commitmentToday: true },
      'alta',
      'compromisso_mesmo_dia',
    ],
    [
      { type: 'INC', impact: 'equipe', severity: 'atrapalha', commitmentToday: false },
      'media',
      'com_alternativa',
    ],
    [
      { type: 'REQ', impact: 'individual', severity: 'sem_urgencia', commitmentToday: false },
      'baixa',
      'sem_urgencia',
    ],
    [
      { type: 'INC', impact: 'individual', severity: 'sem_urgencia', commitmentToday: false },
      'media',
      'com_alternativa',
    ],
  ] as const)('%o → %s', (assessment, priority, reason) => {
    expect(classifyPriority(assessment)).toEqual({ priority, reason })
  })
})

describe('canReopen', () => {
  const now = new Date('2026-10-21T12:00:00Z')
  const resolvedDaysAgo = (days: number) => ({
    status: 'resolvido' as const,
    resolvedAt: new Date(now.getTime() - days * DAY_MS),
  })

  it('allows reopening up to 7 days after resolution', () => {
    expect(canReopen(resolvedDaysAgo(4), now)).toBe(true)
    expect(canReopen(resolvedDaysAgo(7), now)).toBe(true)
  })

  it('refuses after the 7-day window', () => {
    expect(canReopen(resolvedDaysAgo(7.01), now)).toBe(false)
    expect(canReopen(resolvedDaysAgo(10), now)).toBe(false)
  })

  it('refuses tickets that are not resolved', () => {
    expect(canReopen({ status: 'em_andamento', resolvedAt: null }, now)).toBe(false)
  })
})

describe('findSimilarTickets', () => {
  const ticket = (title: string, description: string, category: Category) => ({
    title,
    description,
    category,
  })
  const notebook = ticket(
    'Notebook lento após atualização do Windows',
    'Lentidão geral desde a atualização. Reiniciar não resolveu.',
    'hardware',
  )
  const vpn = ticket(
    'VPN não conecta no notebook — erro 809',
    'O notebook não conecta na VPN e mostra o erro 809.',
    'rede_vpn',
  )
  const sharepoint = ticket(
    'Acesso à pasta Financeiro no SharePoint',
    'Preciso de acesso à pasta do Financeiro.',
    'acesso',
  )

  it('finds the open ticket about the same problem', () => {
    const matches = findSimilarTickets(
      { text: 'A VPN continua com o erro 809', category: 'rede_vpn' },
      [notebook, vpn, sharepoint],
    )
    expect(matches.map((match) => match.ticket)).toEqual([vpn])
  })

  it('does not match a different problem that shares a generic word', () => {
    expect(
      findSimilarTickets(
        { text: 'Meu notebook não conecta na VPN, erro 809', category: 'rede_vpn' },
        [notebook, sharepoint],
      ),
    ).toEqual([])
  })

  it('does not match a different problem in the same category on a single shared word', () => {
    const keyboard = { text: 'Teclado do notebook falhando', category: 'hardware' } as const
    expect(findSimilarTickets(keyboard, [notebook])).toEqual([])
    expect(findSimilarTickets({ text: 'notebook', category: 'hardware' }, [notebook])).toEqual([])
  })

  it('does not take two requests for different products as the same problem', () => {
    const figma = ticket(
      'Licença do Figma',
      'Preciso de uma licença do Figma para as peças da campanha de novembro.',
      'software',
    )
    const illustrator = {
      text: 'Licença do Adobe Illustrator. Preciso de uma licença para a campanha do mês que vem.',
      category: 'software' as const,
    }
    expect(findSimilarTickets(illustrator, [figma])).toEqual([])
  })

  it('ignores filler words, including their plural forms', () => {
    expect(tokenize('vocês estas essas telas')).toEqual(new Set(['tela']))
  })

  it('ignores accents, case and plurals', () => {
    expect(tokenize('Atualizações do Windows')).toEqual(tokenize('atualização windows'))
    expect(tokenize('monitores')).toEqual(tokenize('monitor'))
    expect(tokenize('chamados digitais')).toEqual(tokenize('chamado digital'))
    expect(tokenize('papéis')).toEqual(tokenize('papel'))
  })
})

describe('deskTimeAgo', () => {
  it('returns the desk wall-clock time N days back', () => {
    const now = new Date('2026-10-21T02:00:00Z')
    expect(deskTimeAgo(now, { days: 5, hour: 14, minute: 20 }).toISOString()).toBe(
      '2026-10-15T17:20:00.000Z',
    )
  })
})

describe('TicketIdSchema', () => {
  it('accepts numbers with five or more digits and rejects anything else', () => {
    expect(TicketIdSchema.safeParse('INC-20311').success).toBe(true)
    expect(TicketIdSchema.safeParse('INC-100000').success).toBe(true)
    expect(TicketIdSchema.safeParse('INC-1').success).toBe(false)
    expect(TicketIdSchema.safeParse('ABC-20311').success).toBe(false)
  })
})
