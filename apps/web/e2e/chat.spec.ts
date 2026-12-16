import { expect, test } from './helpers'

test.describe('employee chat with the real model', () => {
  test.skip(!process.env.GOOGLE_GENERATIVE_AI_API_KEY, 'precisa de GOOGLE_GENERATIVE_AI_API_KEY')

  test('answers a help center question and explains its decision', async ({ signIn }) => {
    const page = await signIn('gabriela.rocha@nexo.com.br')
    await page
      .getByLabel('Mensagem', { exact: true })
      .fill('Qual o horário de atendimento do service desk?')
    await page.getByLabel('Mensagem', { exact: true }).press('Enter')

    const reply = page.getByRole('article', { name: 'Resposta do Nexo Assist' }).last()
    await expect(reply).toContainText(/8h?.*18h?/, { timeout: 60_000 })
    await expect(page.getByText('1/30 mensagens nesta sessão')).toBeVisible()

    await reply.getByRole('button', { name: /detalhes/ }).click()
    const details = page.getByRole('region', { name: 'Detalhes da decisão' })
    await expect(details.getByText('O que entendi')).toBeVisible()
    await expect(details.getByText(/^(Alta|Média|Baixa)$/)).toBeVisible()

    await page.reload()
    await expect(
      page.getByRole('article', { name: 'Resposta do Nexo Assist' }).last(),
    ).toContainText(/8h?.*18h?/)
  })

  test('a reply survives a page reload in the middle of the turn', async ({ signIn }) => {
    const page = await signIn('diego.ramos@nexo.com.br')
    await page.getByLabel('Mensagem', { exact: true }).fill('Como configuro o Outlook no celular?')
    await page.getByLabel('Mensagem', { exact: true }).press('Enter')
    await page.waitForTimeout(800)
    await page.reload()

    await expect(page.getByRole('article', { name: 'Resposta do Nexo Assist' })).toContainText(
      /Outlook/,
      { timeout: 60_000 },
    )
    await expect(page.getByText(/instabilidade para responder/)).toHaveCount(0)
  })

  test('⌘↵ while editing a draft saves the edit instead of confirming', async ({ signIn }) => {
    const page = await signIn('fabio.nunes@nexo.com.br')
    await page
      .getByLabel('Mensagem', { exact: true })
      .fill(
        'Quero abrir um chamado: meu mouse sem fio parou de funcionar hoje. Só eu sou afetado, estou usando o touchpad e não é urgente.',
      )
    await page.getByLabel('Mensagem', { exact: true }).press('Enter')
    await expect(page.getByRole('button', { name: /Confirmar/ })).toBeVisible({ timeout: 90_000 })

    await page.getByRole('button', { name: 'Editar' }).click()
    const title = page.getByLabel('Título')
    await expect(title).toBeFocused()
    await title.fill('Mouse sem fio não responde')
    await title.press('Meta+Enter')

    await expect(page.getByRole('heading', { name: 'Mouse sem fio não responde' })).toBeVisible()
    await expect(page.getByText('Aguardando confirmação')).toBeVisible()
    await expect(page.getByText(/Pronto! Abri o/)).toHaveCount(0)
  })

  test('a reply lost on the way is recovered without resending the message', async ({ signIn }) => {
    const page = await signIn('elisa.prado@nexo.com.br')
    let dropped = false
    await page.route('**/api/chat', async (route) => {
      const typing = route.request().postData()?.includes('"typing"') ?? false
      if (route.request().method() !== 'POST' || typing || dropped) return route.continue()
      dropped = true
      await route.fetch()
      await route.abort()
    })
    await page.getByLabel('Mensagem', { exact: true }).fill('Qual o horário do service desk?')
    await page.getByLabel('Mensagem', { exact: true }).press('Enter')

    await expect(page.getByRole('article', { name: 'Resposta do Nexo Assist' })).toContainText(
      /8h?.*18h?/,
      { timeout: 60_000 },
    )
    await expect(page.getByText('Qual o horário do service desk?')).toHaveCount(1)
    await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0)
    await expect(page.getByText('1/30 mensagens nesta sessão')).toBeVisible()
  })
})
