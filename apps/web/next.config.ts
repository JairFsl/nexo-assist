import { resolve } from 'node:path'
import { loadEnvConfig } from '@next/env'
import type { NextConfig } from 'next'

loadEnvConfig(resolve(__dirname, '../..'), process.env.NODE_ENV !== 'production', console, true)

const SECURITY_HEADERS = [
  {
    key: 'Content-Security-Policy',
    value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
  },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
]

const nextConfig: NextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  typedRoutes: true,
  serverExternalPackages: ['@mastra/*'],
  outputFileTracingIncludes: { '/**': ['../../packages/agent/drizzle/**/*'] },
  headers() {
    return Promise.resolve([{ source: '/:path*', headers: SECURITY_HEADERS }])
  },
}

export default nextConfig
