import { describe, expect, it } from 'vitest'
import { ARTICLES, getArticle, searchArticles } from '.'

describe('help center', () => {
  it('has between 5 and 10 articles with unique ids', () => {
    expect(ARTICLES.length).toBeGreaterThanOrEqual(5)
    expect(ARTICLES.length).toBeLessThanOrEqual(10)
    expect(new Set(ARTICLES.map((article) => article.id)).size).toBe(ARTICLES.length)
  })

  it('finds the VPN 809 article from a natural description', () => {
    const [first] = searchArticles(
      'Meu notebook não conecta na VPN desde ontem. Aparece o erro 809.',
    )
    expect(first?.article.id).toBe('vpn-erro-809')
  })

  it('flags the VPN article as not applicable on Windows 11', () => {
    const [onWin11] = searchArticles('vpn erro 809', { os: 'Windows 11' })
    const [onWin10] = searchArticles('vpn erro 809', { os: 'Windows 10' })
    expect(onWin11?.appliesToUser).toBe(false)
    expect(onWin10?.appliesToUser).toBe(true)
  })

  it.each([
    ['Qual o horário de atendimento do service desk?', 'horario-service-desk'],
    ['esqueci minha senha da rede', 'redefinir-senha-rede'],
    ['o outlook do celular não sincroniza', 'outlook-celular'],
    ['qual a senha do wifi para um visitante?', 'wifi-visitantes'],
    ['preciso instalar um programa', 'solicitar-software'],
    ['troquei de celular e perdi o autenticador', 'mfa-novo-celular'],
    ['meu computador está muito lento', 'notebook-lento'],
    ['preciso de permissão numa pasta do sharepoint', 'acesso-sharepoint'],
    ['como peço minhas férias?', 'outros-atendimentos'],
  ])('"%s" → %s', (query, id) => {
    expect(searchArticles(query)[0]?.article.id).toBe(id)
  })

  it('returns nothing for unrelated text', () => {
    expect(searchArticles('xyz qwerty')).toEqual([])
  })

  it('looks up articles by id', () => {
    expect(getArticle('vpn-erro-809')?.title).toBe('VPN com erro 809')
    expect(getArticle('nope')).toBeUndefined()
  })
})
