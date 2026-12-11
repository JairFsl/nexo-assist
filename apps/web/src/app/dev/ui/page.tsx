import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { UiPreview } from './ui-preview'

export const metadata: Metadata = { title: 'Componentes · Nexo Assist' }

export default function UiPreviewPage() {
  if (process.env.NODE_ENV === 'production') notFound()
  return <UiPreview />
}
