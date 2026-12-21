import type { NextConfig } from 'next'

/**
 * Response headers for every route. Vercel already sends HSTS.
 *
 * The CSP keeps 'unsafe-inline' for scripts because Next.js emits inline bootstrap
 * scripts and this site has no per-request nonce; the real gains are the closed
 * allow-lists below (no foreign scripts except Google Tag Manager, no frames, no
 * plugins, forms and base URI pinned to this origin). Google Analytics is the only
 * third party, and it loads only after the visitor accepts the banner.
 */
// React's development build reconstructs stacks with eval(); production never gets this token.
const devEval = process.env.NODE_ENV === 'production' ? '' : " 'unsafe-eval'"
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${devEval} https://www.googletagmanager.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://www.googletagmanager.com https://*.google-analytics.com",
  "font-src 'self'",
  "connect-src 'self' https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com",
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ')

const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), browsing-topics=()' },
]

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Next infers the workspace root by walking up to the nearest lockfile, which from
  // this repo resolves to the parent Business/ folder (it holds a package-lock.json).
  // Pin tracing to this directory so the build only ever traces files of this app.
  outputFileTracingRoot: __dirname,
  images: {
    formats: ['image/avif', 'image/webp'],
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }]
  },
  async redirects() {
    return [
      // /privacy was renamed to /privacy-policy on 2026-12-20 (Meta app submission);
      // keep the old path working. Retired routes stay out of the sitemap.
      { source: '/privacy', destination: '/privacy-policy', statusCode: 301 },
    ]
  },
}

export default nextConfig
