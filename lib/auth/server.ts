import { createNeonAuth } from '@neon/auth/next/server'

// Neon Auth (Managed Better Auth). Server-only: route handlers, proxy.
export const auth = createNeonAuth({
  baseUrl: process.env.NEON_AUTH_BASE_URL!,
  cookies: { secret: process.env.NEON_AUTH_COOKIE_SECRET! },
})

export type SessionUser = {
  id: string
  email: string
  name: string | null
  image: string | null
  emailVerified: boolean
}

/** The signed-in user for this request, or null. */
export async function getSessionUser(): Promise<SessionUser | null> {
  const { data: session } = await auth.getSession()
  const user = session?.user
  if (!user) return null
  return {
    id: user.id,
    email: user.email,
    name: user.name || null,
    image: user.image || null,
    emailVerified: Boolean(user.emailVerified),
  }
}

/**
 * The signed-in admin, or null. Requires a VERIFIED email: Neon Auth lets
 * anyone sign up with any address, so an allowlisted but unverified email
 * must not grant admin.
 */
export async function getAdminUser(): Promise<SessionUser | null> {
  const { isAdminEmail } = await import('@/lib/admin')
  const user = await getSessionUser()
  if (!user || !user.emailVerified || !isAdminEmail(user.email)) return null
  return user
}
