import type { Metadata } from 'next'
import { Newsreader, Schibsted_Grotesk } from 'next/font/google'
import type { ReactNode } from 'react'
import './globals.css'

const schibsted = Schibsted_Grotesk({
  subsets: ['latin'],
  style: ['normal', 'italic'],
  variable: '--font-schibsted',
  display: 'swap',
})

const newsreader = Newsreader({
  subsets: ['latin'],
  weight: ['400'],
  variable: '--font-newsreader',
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'Nexo Assist',
  description: 'Service desk de TI da Nexo: seu problema de TI, resolvido em uma conversa.',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" className={`${schibsted.variable} ${newsreader.variable}`}>
      <body>{children}</body>
    </html>
  )
}
