import { expect, test } from '@playwright/test'

test('component preview renders without runtime errors', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })

  await page.goto('/dev/ui')

  await expect(page.getByRole('heading', { name: 'Nexo Assist · componentes' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible()

  await page.getByRole('button', { name: 'Minha equipe' }).click()
  await expect(page.getByRole('button', { name: 'Minha equipe' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )

  await page.getByRole('button', { name: 'Mostrar senha' }).click()
  await expect(page.getByLabel('Senha', { exact: true })).toHaveAttribute('type', 'text')

  expect(errors).toEqual([])
})
