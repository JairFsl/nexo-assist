'use server'

import { redirect } from 'next/navigation'
import { z } from 'zod'
import { HOME_BY_ROLE } from '@/lib/routes'
import { findUserByEmail } from './directory'
import { createSession, deleteSession } from './session'

export interface LoginState {
  errors?: { email?: string | undefined; password?: string | undefined }
}

const LoginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Informe seu e-mail corporativo.')
    .pipe(z.email('Digite um e-mail válido, como nome@nexo.com.br.')),
  password: z.string().min(1, 'Informe sua senha.'),
})

/** Signs in a sample user (any password is accepted) and sends them to their area. */
export async function login(_previous: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = LoginSchema.safeParse(Object.fromEntries(formData))
  if (!parsed.success) {
    const { fieldErrors } = z.flattenError(parsed.error)
    return { errors: { email: fieldErrors.email?.[0], password: fieldErrors.password?.[0] } }
  }

  const user = findUserByEmail(parsed.data.email)
  if (!user)
    return { errors: { email: 'Não encontramos esse e-mail na Nexo. Confira o endereço.' } }

  await createSession(
    { userId: user.id, role: user.role },
    { remember: formData.get('remember') === 'on' },
  )
  redirect(HOME_BY_ROLE[user.role])
}

/** Ends the session and returns to the login screen. */
export async function logout() {
  await deleteSession()
  redirect('/entrar')
}
