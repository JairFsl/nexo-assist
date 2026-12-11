import type { Metadata } from 'next'
import { LoginForm } from '@/components/auth/login-form'
import { LoginShowcase } from '@/components/auth/login-showcase'

export const metadata: Metadata = { title: 'Entrar · Nexo Assist' }

export default function LoginPage() {
  return (
    <div className="flex min-h-screen">
      <LoginShowcase />
      <main className="flex flex-1 flex-col justify-between px-14 py-10">
        <p className="flex items-center justify-end gap-1.5 text-ui">
          <span className="text-ink-3">Problema para entrar?</span>
          <a href="tel:4000" className="font-semibold text-primary-text hover:underline">
            Ligue no ramal 4000
          </a>
        </p>
        <div className="flex justify-center">
          <LoginForm />
        </div>
        <footer className="flex justify-between text-label text-ink-3">
          <span>© 2026 Nexo · Service desk de TI</span>
          <span>Privacidade e uso de dados</span>
        </footer>
      </main>
    </div>
  )
}
