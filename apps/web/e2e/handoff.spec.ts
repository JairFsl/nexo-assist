import { expect, test } from './helpers'

test.describe('handoff between the employee chat and the analyst console', () => {
  test('analyst assumes, talks to the employee and gives the conversation back', async ({
    signIn,
  }) => {
    const employee = await signIn('ana.souza@nexo.com.br')
    const requested = await employee.request.post('/api/chat', { data: { type: 'analyst' } })
    expect(requested.ok()).toBe(true)
    await employee.reload()
    await expect(employee.getByText('Aguardando atendente')).toBeVisible()
    await expect(
      employee.getByLabel('Histórico da conversa').getByText(/Transferida para o Suporte N1/),
    ).toBeVisible()

    const analyst = await signIn('rafael.lima@nexo.com.br')
    await analyst.getByRole('button', { name: /Ana Souza/ }).click()
    await expect(analyst.getByText('Ana espera um atendente')).toBeVisible()
    await expect(analyst.getByText(/Resumo da transferência/)).toBeVisible()
    await expect(analyst.getByText(/Motivo: O funcionário pediu um analista/)).toBeVisible()
    await analyst.getByRole('button', { name: 'Assumir atendimento' }).click()
    await expect(
      analyst
        .getByLabel('Conversa com Ana Souza')
        .getByText('Rafael Lima assumiu · agent pausado', { exact: false }),
    ).toBeVisible()
    await analyst.waitForTimeout(4000)
    await expect(analyst.getByRole('button', { name: 'Encerrar atendimento' })).toBeVisible()
    await expect(analyst.getByRole('button', { name: 'Minhas 1' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )

    await analyst.getByLabel('Mensagem para Ana').fill('Olá, Ana! Aqui é o Rafael.')
    await analyst.getByLabel('Mensagem para Ana').press('Enter')
    await expect(
      employee.getByLabel('Histórico da conversa').getByText('Olá, Ana! Aqui é o Rafael.'),
    ).toBeVisible({ timeout: 10_000 })

    await employee.getByLabel('Mensagem', { exact: true }).fill('Obrigada, Rafael!')
    await employee.getByLabel('Mensagem', { exact: true }).press('Enter')
    await expect(
      analyst.getByLabel('Conversa com Ana Souza').getByText('Obrigada, Rafael!'),
    ).toBeVisible({ timeout: 10_000 })
    await expect(employee.getByText('0/30 mensagens nesta sessão')).toBeHidden()

    await analyst.getByRole('button', { name: 'Devolver ao agent' }).click()
    await expect(employee.getByText('Assistente online')).toBeVisible({ timeout: 10_000 })
    await expect(employee.getByText('0/30 mensagens nesta sessão')).toBeVisible()
  })

  test('a closed conversation lets the employee start a new one', async ({ signIn }) => {
    const employee = await signIn('bruno.tavares@nexo.com.br')
    await employee.request.post('/api/chat', { data: { type: 'analyst' } })

    const analyst = await signIn('juliana.costa@nexo.com.br')
    await analyst.getByRole('button', { name: /Bruno Tavares/ }).click()
    await analyst.getByRole('button', { name: 'Assumir atendimento' }).click()
    await analyst.getByRole('button', { name: 'Encerrar atendimento' }).click()
    await expect(analyst.getByText('Atendimento encerrado.')).toBeVisible()

    await employee.reload()
    await expect(employee.getByText('Esta conversa foi encerrada.')).toBeVisible()
    await employee.getByRole('button', { name: 'Nova conversa' }).click()
    await expect(employee.getByText('0/30 mensagens nesta sessão')).toBeVisible()
    await expect(employee.getByText('Assistente online')).toBeVisible()
  })

  test('an employee cannot use the analyst console', async ({ signIn }) => {
    const employee = await signIn('carla.mendes@nexo.com.br')
    const response = await employee.request.get('/api/console')
    expect(response.status()).toBe(401)
  })
})
