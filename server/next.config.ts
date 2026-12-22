import type { NextConfig } from 'next'
export default {
  poweredByHeader: false,
  serverExternalPackages: ['@node-rs/argon2', 'pg', 'ioredis', 'undici'],
  headers: async () => [{
    source: '/:path*',
    headers: [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Cache-Control', value: 'no-store' },
    ],
  }],
} satisfies NextConfig
