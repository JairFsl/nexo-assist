import { resolve } from 'node:path'
import { loadEnvConfig } from '@next/env'
import type { NextConfig } from 'next'

loadEnvConfig(resolve(__dirname, '../..'), process.env.NODE_ENV !== 'production', console, true)

const nextConfig: NextConfig = {
  poweredByHeader: false,
  devIndicators: { position: 'bottom-right' },
  typedRoutes: true,
}

export default nextConfig
