'use client'

import { createAuthClient } from '@neon/auth/next'

// Browser client; talks to the same-origin proxy at /api/auth.
export const authClient = createAuthClient()

export type AppUser = {
  id: string
  email: string
  name: string | null
  image: string | null
  emailVerified: boolean
}

export function toAppUser(user: any): AppUser | null {
  if (!user) return null
  return {
    id: user.id,
    email: user.email,
    name: user.name || null,
    image: user.image || null,
    emailVerified: Boolean(user.emailVerified),
  }
}

/** Current user from the session (for non-React code such as lib/api/*). */
export async function getCurrentUser(): Promise<AppUser | null> {
  const { data } = await authClient.getSession()
  return toAppUser(data?.user)
}

// Short-lived (15 min) Neon Auth JWT for the Data API, cached until 60s before
// expiry. Fetched from the same-origin auth proxy's /token endpoint.
let cachedToken: { token: string; exp: number } | null = null
let inflight: Promise<string | null> | null = null

function jwtExp(token: string): number {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
    return typeof payload.exp === 'number' ? payload.exp * 1000 : 0
  } catch {
    return 0
  }
}

/** JWT for the Neon Data API (null when signed out). */
export async function getAccessToken(): Promise<string | null> {
  if (cachedToken && cachedToken.exp - 60_000 > Date.now()) return cachedToken.token
  if (!inflight) {
    inflight = fetch('/api/auth/token', { credentials: 'same-origin' })
      .then(async (res) => {
        if (!res.ok) return null
        const body = await res.json()
        const token: string | undefined = body?.token
        cachedToken = token ? { token, exp: jwtExp(token) } : null
        return token ?? null
      })
      .catch(() => null)
      .finally(() => {
        inflight = null
      })
  }
  return inflight
}

/** Forget the cached JWT (call on sign-out / user change). */
export function clearAccessToken() {
  cachedToken = null
}
