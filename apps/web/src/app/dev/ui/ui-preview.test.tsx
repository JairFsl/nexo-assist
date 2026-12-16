import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { UiPreview } from './ui-preview'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('UiPreview', () => {
  it('renders every primitive without runtime errors and keeps them interactive', () => {
    const consoleError = vi.spyOn(console, 'error')
    render(<UiPreview />)

    expect(screen.getByRole('heading', { name: 'Nexo Assist · componentes' })).toBeDefined()
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeDefined()

    const team = screen.getByRole('button', { name: 'Minha equipe' })
    fireEvent.click(team)
    expect(team.getAttribute('aria-pressed')).toBe('true')

    fireEvent.click(screen.getByRole('button', { name: 'Mostrar senha' }))
    expect(screen.getByLabelText('Senha', { exact: true }).getAttribute('type')).toBe('text')
    expect(consoleError).not.toHaveBeenCalled()
  })
})
