'use client'

import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail } from 'lucide-react'
import { useActionState, useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { IconButton } from '@/components/ui/icon-button'
import { TextField } from '@/components/ui/text-field'
import { login, type LoginState } from '@/server/auth-actions'

const INITIAL_STATE: LoginState = {}

/** Login form: corporate e-mail, password with visibility toggle and "keep me signed in". */
export function LoginForm() {
  const [state, action, pending] = useActionState(login, INITIAL_STATE)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [showPassword, setShowPassword] = useState(false)
  const [showHelp, setShowHelp] = useState(false)
  const emailRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (state.errors?.email) emailRef.current?.focus()
    else if (state.errors?.password) passwordRef.current?.focus()
  }, [state])

  return (
    <form action={action} noValidate className="flex w-[380px] flex-col gap-7">
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-display leading-[1.1] tracking-[-0.8px] text-ink">
          Entrar
        </h1>
        <p className="text-title leading-normal text-ink-3">
          Use seu e-mail corporativo e a senha da rede Nexo.
        </p>
      </div>

      <div className="flex flex-col gap-[18px]">
        <TextField
          ref={emailRef}
          label="E-mail corporativo"
          icon={Mail}
          name="email"
          type="email"
          autoComplete="username"
          placeholder="nome@nexo.com.br"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value)
          }}
          error={state.errors?.email}
          autoFocus
        />
        <TextField
          ref={passwordRef}
          label="Senha"
          icon={LockKeyhole}
          name="password"
          type={showPassword ? 'text' : 'password'}
          autoComplete="current-password"
          value={password}
          onChange={(event) => {
            setPassword(event.target.value)
          }}
          error={state.errors?.password}
          labelAction={
            <button
              type="button"
              className="rounded-sm text-ui font-medium text-primary-text hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cta"
              aria-expanded={showHelp}
              aria-controls="login-help"
              onClick={() => {
                setShowHelp((visible) => !visible)
              }}
            >
              Esqueci minha senha
            </button>
          }
          trailing={
            <IconButton
              icon={showPassword ? EyeOff : Eye}
              label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
              iconSize={16}
              className="size-[30px] rounded-md text-ink-3"
              onClick={() => {
                setShowPassword((visible) => !visible)
              }}
            />
          }
        />
        <Checkbox
          name="remember"
          label="Manter conectado neste computador"
          checked={remember}
          onChange={(event) => {
            setRemember(event.target.checked)
          }}
          className="pt-0.5"
        />
      </div>

      <Button
        type="submit"
        size="lg"
        trailingIcon={ArrowRight}
        loading={pending}
        className="w-full"
      >
        Entrar
      </Button>

      <div
        id="login-help"
        aria-live="polite"
        className="min-h-[31px] border-t border-rule pt-4 text-label text-ink-3"
      >
        {showHelp && (
          <p>
            Nesta demonstração, qualquer senha funciona para os funcionários e analistas de exemplo.
            Para redefinir a senha da rede, ligue no ramal 4000.
          </p>
        )}
      </div>
    </form>
  )
}
