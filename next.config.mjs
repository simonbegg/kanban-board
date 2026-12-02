// Content Security Policy. Paddle needs both live and sandbox hosts or
// checkout breaks silently. *.neon.tech covers the Neon Data API (browser
// queries) and the Neon Auth OAuth frame.
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://cdn.seline.com https://va.vercel-scripts.com https://cdn.paddle.com https://sandbox-cdn.paddle.com",
  "style-src 'self' 'unsafe-inline' https://cdn.paddle.com https://sandbox-cdn.paddle.com",
  "img-src 'self' data: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://*.neon.tech https://*.seline.so https://*.seline.com https://vitals.vercel-insights.com https://*.paddle.com",
  "frame-src 'self' https://*.neon.tech https://buy.paddle.com https://sandbox-buy.paddle.com",
  "frame-ancestors 'none'",
].join('; ')

const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-XSS-Protection', value: '1; mode=block' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  { key: 'Content-Security-Policy', value: csp },
]

/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    unoptimized: true,
  },
  // Browser code needs the Data API URL; Neon's env pull names it NEON_DATA_API_URL.
  env: {
    NEXT_PUBLIC_NEON_DATA_API_URL: process.env.NEXT_PUBLIC_NEON_DATA_API_URL || process.env.NEON_DATA_API_URL,
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }]
  },
}

export default nextConfig
