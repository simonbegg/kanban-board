import { auth } from '@/lib/auth/server'

// Neon Auth: refreshes the session and completes the OAuth verifier flow.
// Pages not listed here require a session and redirect to /signin.
// API routes listed here authenticate themselves (Paddle signature, CRON_SECRET).
// Security headers live in next.config.mjs.
export default auth.middleware({
  loginUrl: '/signin',
  publicRoutes: [
    '/',
    '/signin',
    '/signup',
    '/pricing',
    '/privacy',
    '/refund-policy',
    '/terms-and-conditions',
    '/auth/reset-password',
    '/api/paddle/webhook',
    '/api/email/send-task-summary',
    '/api/slack/check-old-cards',
  ],
})

export const config = {
  // Skip Next internals and public/ assets.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|json|txt|xml)$).*)'],
}
