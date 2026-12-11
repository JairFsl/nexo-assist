import nextVitals from 'eslint-config-next/core-web-vitals'
import { baseConfig } from './base.js'

/** ESLint config for the Next.js app: base rules plus Next.js and React recommendations. */
export const nextConfig = [
  { ignores: ['.next/**', 'next-env.d.ts', 'playwright-report/**', 'test-results/**'] },
  ...nextVitals,
  ...baseConfig,
]
