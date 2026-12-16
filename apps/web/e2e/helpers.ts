import { test as base, type BrowserContext, type Page } from '@playwright/test'

export { expect } from '@playwright/test'

/** Playwright test with `signIn`: logs a sample user in, each in its own context, closed after the test. */
export const test = base.extend<{ signIn: (email: string) => Promise<Page> }>({
  signIn: async ({ browser }, provide) => {
    const contexts: BrowserContext[] = []
    await provide(async (email) => {
      const context = await browser.newContext()
      contexts.push(context)
      const page = await context.newPage()
      await page.goto('/entrar')
      await page.getByLabel('E-mail corporativo').fill(email)
      await page.getByLabel('Senha', { exact: true }).fill('qualquer-senha')
      await page.getByRole('button', { name: 'Entrar' }).click()
      await page.waitForURL(/\/(atendimento|console)$/)
      return page
    })
    await Promise.all(contexts.map((context) => context.close()))
  },
})
