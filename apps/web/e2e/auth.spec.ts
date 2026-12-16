import { expect, test, type Page } from '@playwright/test'
import { SignJWT } from 'jose'
import { E2E_SESSION_SECRET } from './session-secret'

const DAY_S = 24 * 60 * 60

async function signIn(page: Page, email: string, { remember = true } = {}) {
  await page.goto('/entrar')
  await page.getByLabel('E-mail corporativo').fill(email)
  await page.getByLabel('Senha', { exact: true }).fill('qualquer-senha')
  if (!remember) await page.getByLabel('Manter conectado neste computador').uncheck()
  await page.getByRole('button', { name: 'Entrar' }).click()
}

async function sessionCookie(page: Page) {
  const cookies = await page.context().cookies()
  return cookies.find((cookie) => cookie.name === 'nexo_session')
}

test.describe('login', () => {
  test('sends visitors to the login screen', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveURL('/entrar')
    await page.goto('/perfil')
    await expect(page).toHaveURL('/entrar')
    await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible()
  })

  test('validates empty fields, a malformed e-mail and an unknown e-mail', async ({ page }) => {
    await page.goto('/entrar')
    await page.getByRole('button', { name: 'Entrar' }).click()
    await expect(page.getByText('Informe seu e-mail corporativo.')).toBeVisible()
    await expect(page.getByText('Informe sua senha.')).toBeVisible()

    await page.getByLabel('E-mail corporativo').fill('ana.souza')
    await page.getByLabel('Senha', { exact: true }).fill('x')
    await page.getByRole('button', { name: 'Entrar' }).click()
    await expect(page.getByText('Digite um e-mail válido, como nome@nexo.com.br.')).toBeVisible()

    await page.getByLabel('E-mail corporativo').fill('alguem@nexo.com.br')
    await page.getByLabel('Senha', { exact: true }).fill('x')
    await page.getByRole('button', { name: 'Entrar' }).click()
    await expect(page.getByText('Não encontramos esse e-mail na Nexo.')).toBeVisible()
    await expect(page.getByLabel('E-mail corporativo')).toHaveValue('alguem@nexo.com.br')
    await expect(page).toHaveURL('/entrar')
  })

  test('explains the demo password from "Esqueci minha senha"', async ({ page }) => {
    await page.goto('/entrar')
    await page.getByRole('button', { name: 'Esqueci minha senha' }).click()
    await expect(page.getByText('qualquer senha funciona')).toBeVisible()
  })

  test('signs an employee in with any password and keeps them signed in for 30 days', async ({
    page,
  }) => {
    await signIn(page, 'Ana.Souza@nexo.com.br')
    await expect(page).toHaveURL('/atendimento')
    await expect(page.getByText('ana.souza@nexo.com.br')).toBeVisible()

    const cookie = await sessionCookie(page)
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Lax' })
    const lifetime = (cookie?.expires ?? 0) - Date.now() / 1000
    expect(lifetime).toBeGreaterThan(29 * DAY_S)
    expect(lifetime).toBeLessThanOrEqual(30 * DAY_S)
  })

  test('without "Manter conectado" the session ends with the browser', async ({ page }) => {
    await signIn(page, 'ana.souza@nexo.com.br', { remember: false })
    await expect(page).toHaveURL('/atendimento')
    expect((await sessionCookie(page))?.expires).toBe(-1)
  })

  test('moves focus to the field that needs fixing', async ({ page }) => {
    await page.goto('/entrar')
    await page.getByLabel('E-mail corporativo').fill('ana.souza@nexo.com.br')
    await page.getByRole('button', { name: 'Entrar' }).click()
    await expect(page.getByText('Informe sua senha.')).toBeVisible()
    await expect(page.getByLabel('Senha', { exact: true })).toBeFocused()
    await expect(page.getByLabel('E-mail corporativo')).toHaveValue('ana.souza@nexo.com.br')
  })

  test('clears a validly signed session of a user that no longer exists', async ({
    page,
    context,
  }) => {
    const token = await new SignJWT({ role: 'employee' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('removed.user')
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode(E2E_SESSION_SECRET))
    await context.addCookies([
      { name: 'nexo_session', value: token, domain: 'localhost', path: '/' },
    ])
    await page.goto('/atendimento')
    await expect(page).toHaveURL('/entrar')
    expect(await sessionCookie(page)).toBeUndefined()
  })

  test('rejects a tampered session cookie', async ({ page, context }) => {
    await context.addCookies([
      { name: 'nexo_session', value: 'not.a.jwt', domain: 'localhost', path: '/' },
    ])
    await page.goto('/atendimento')
    await expect(page).toHaveURL('/entrar')
  })
})

test.describe('roles', () => {
  test('keeps employees out of the analyst console', async ({ page }) => {
    await signIn(page, 'carla.mendes@nexo.com.br')
    await expect(page).toHaveURL('/atendimento')
    await page.goto('/console')
    await expect(page).toHaveURL('/atendimento')
    await page.goto('/entrar')
    await expect(page).toHaveURL('/atendimento')
  })

  test('sends analysts to the console and keeps them out of the employee area', async ({
    page,
  }) => {
    await signIn(page, 'rafael.lima@nexo.com.br')
    await expect(page).toHaveURL('/console')
    await page.goto('/perfil')
    await expect(page).toHaveURL('/console')
  })
})

test.describe('logout', () => {
  test('employee "Sair" clears the session', async ({ page }) => {
    await signIn(page, 'ana.souza@nexo.com.br')
    await page.getByRole('button', { name: 'Sair' }).click()
    await expect(page).toHaveURL('/entrar')
    expect(await sessionCookie(page)).toBeUndefined()
    await page.goto('/perfil')
    await expect(page).toHaveURL('/entrar')
  })

  test('analyst signs out from the avatar menu', async ({ page }) => {
    await signIn(page, 'rafael.lima@nexo.com.br')
    await page.getByRole('button', { name: 'Rafael Lima: abrir menu da conta' }).click()
    await page.getByRole('button', { name: 'Sair' }).click()
    await expect(page).toHaveURL('/entrar')
    expect(await sessionCookie(page)).toBeUndefined()
  })
})

test.describe('expired session', () => {
  test('a server action after the session ended goes back to the login', async ({ page }) => {
    await signIn(page, 'ana.souza@nexo.com.br')
    await expect(page).toHaveURL('/atendimento')
    await page.goto('/perfil')
    await page.context().clearCookies()
    await page.getByRole('button', { name: 'Redefinir senha' }).click()
    await expect(page).toHaveURL('/entrar')
    await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible()
  })

  test('"Sair" after the session ended still reaches the login', async ({ page }) => {
    await signIn(page, 'ana.souza@nexo.com.br')
    await expect(page).toHaveURL('/atendimento')
    await page.context().clearCookies()
    await page.getByRole('button', { name: 'Sair' }).click()
    await expect(page).toHaveURL('/entrar')
  })
})

test.describe('Meu perfil', () => {
  test('shows the employee data and simulates the password reset', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))

    await signIn(page, 'ana.souza@nexo.com.br')
    await page.getByRole('link', { name: 'Meu perfil' }).click()
    await expect(page).toHaveURL('/perfil')
    await expect(page.getByRole('link', { name: 'Meu perfil' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    await expect(page.getByRole('heading', { name: 'Meu perfil' })).toBeVisible()
    await expect(page.getByText('Alterada há 42 dias')).toBeVisible()
    await expect(page.getByText('Gerenciado pela TI')).toBeVisible()
    await expect(
      page.getByText('Enviaremos um link de redefinição para ana.souza@nexo.com.br.'),
    ).toBeVisible()

    await page.getByRole('button', { name: 'Redefinir senha' }).click()
    await expect(
      page.getByText(/^Link enviado para ana\.souza@nexo\.com\.br às \d{2}:\d{2}/),
    ).toBeVisible()
    await expect(page.getByRole('button', { name: 'Reenviar link' })).toBeVisible()
    expect(errors).toEqual([])
  })
})

test.describe('errors and missing pages', () => {
  test('API calls without a session get 401 JSON instead of the login page', async ({
    request,
  }) => {
    const chat = await request.get('/api/chat', { maxRedirects: 0 })
    expect(chat.status()).toBe(401)
    expect(await chat.json()).toEqual({ error: 'sessao_invalida' })
    const desk = await request.post('/api/console', { data: {}, maxRedirects: 0 })
    expect(desk.status()).toBe(401)
  })

  test('an unknown address shows the not-found page', async ({ page }) => {
    await signIn(page, 'ana.souza@nexo.com.br')
    await page.waitForURL('**/atendimento')
    await page.goto('/endereco-que-nao-existe')
    await expect(page.getByRole('heading', { name: 'Página não encontrada' })).toBeVisible()
  })
})

test('pages are sent with security headers', async ({ request }) => {
  const response = await request.get('/entrar')
  expect(response.headers()['content-security-policy']).toContain("frame-ancestors 'none'")
  expect(response.headers()['x-content-type-options']).toBe('nosniff')
  expect(response.headers()['referrer-policy']).toBe('strict-origin-when-cross-origin')
})
