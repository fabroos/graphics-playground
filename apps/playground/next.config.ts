import type { NextConfig } from 'next'

const config: NextConfig = {
  transpilePackages: ['@pg/math', '@pg/gl'],
  reactStrictMode: true,
}

export default config
