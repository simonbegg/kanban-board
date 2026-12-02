'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { authClient, clearAccessToken, toAppUser, type AppUser } from '@/lib/auth/client'
import { logger } from '@/lib/logger'

type AuthError = { message: string; code?: string } | null
type BootstrapStatus = 'existing' | 'claimed' | 'created' | 'verify_required' | 'no_user' | 'error'

type AuthContextType = {
  user: AppUser | null
  loading: boolean
  /** 'verify_required' when this email has boards from before the move to Neon that need an email code to unlock. */
  accountStatus: BootstrapStatus | null
  signIn: (email: string, password: string) => Promise<{ error: AuthError }>
  signUp: (email: string, password: string, fullName?: string) => Promise<{ error: AuthError }>
  signInWithGoogle: (callbackPath?: string) => Promise<{ error: AuthError }>
  signOut: () => Promise<void>
  /** Emails a 6-digit password-reset code. */
  resetPassword: (email: string) => Promise<{ error: AuthError }>
  /** Sets a new password using the emailed code. */
  completePasswordReset: (email: string, otp: string, newPassword: string) => Promise<{ error: AuthError }>
  /** Emails a 6-digit verification code to the signed-in user. */
  sendVerificationCode: () => Promise<{ error: AuthError }>
  /** Verifies the code, then re-runs the account claim. */
  verifyEmail: (otp: string) => Promise<{ error: AuthError }>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

function toError(result: { error?: any } | undefined | null, fallback = 'Something went wrong'): AuthError {
  const err = result?.error
  if (!err) return null
  return { message: err.message || err.statusText || fallback, code: err.code }
}

async function call(fn: () => Promise<any>): Promise<{ error: AuthError }> {
  try {
    return { error: toError(await fn()) }
  } catch (err: any) {
    return { error: { message: err?.message || 'Something went wrong', code: err?.code } }
  }
}

async function bootstrap(): Promise<BootstrapStatus> {
  try {
    const res = await fetch('/api/account/bootstrap', { method: 'POST' })
    if (!res.ok) return 'error'
    const body = await res.json()
    return body.status as BootstrapStatus
  } catch (err) {
    logger.error('Account bootstrap failed:', err)
    return 'error'
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { data: session, isPending } = authClient.useSession()
  const [user, setUser] = useState<AppUser | null>(null)
  const [accountStatus, setAccountStatus] = useState<BootstrapStatus | null>(null)
  const [bootstrapping, setBootstrapping] = useState(false)
  const bootstrappedFor = useRef<string | null>(null)

  const sessionUser = toAppUser(session?.user)
  const sessionUserId = sessionUser?.id ?? null

  // Make sure the profile exists (or the migrated one is claimed) before the
  // app starts querying data for this user.
  useEffect(() => {
    if (isPending) return
    if (!sessionUserId) {
      bootstrappedFor.current = null
      setUser(null)
      setAccountStatus(null)
      return
    }
    if (bootstrappedFor.current === sessionUserId) {
      setUser(sessionUser)
      return
    }
    bootstrappedFor.current = sessionUserId
    clearAccessToken()
    setBootstrapping(true)
    bootstrap().then((status) => {
      logger.debug('Account bootstrap:', status)
      setAccountStatus(status)
      setUser(sessionUser)
      setBootstrapping(false)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPending, sessionUserId])

  const signIn = (email: string, password: string) =>
    call(() => authClient.signIn.email({ email, password }))

  const signUp = (email: string, password: string, fullName?: string) =>
    call(() => authClient.signUp.email({ email, password, name: fullName?.trim() || email.split('@')[0] }))

  const signInWithGoogle = (callbackPath = '/board') =>
    call(() => authClient.signIn.social({ provider: 'google', callbackURL: `${window.location.origin}${callbackPath}` }))

  const signOut = async () => {
    await authClient.signOut()
    clearAccessToken()
    bootstrappedFor.current = null
    setUser(null)
    setAccountStatus(null)
  }

  const resetPassword = (email: string) =>
    call(() => authClient.emailOtp.sendVerificationOtp({ email, type: 'forget-password' }))

  const completePasswordReset = (email: string, otp: string, password: string) =>
    call(() => authClient.emailOtp.resetPassword({ email, otp, password }))

  const sendVerificationCode = useCallback(async () => {
    if (!user) return { error: { message: 'Not signed in' } }
    return call(() => authClient.emailOtp.sendVerificationOtp({ email: user.email, type: 'email-verification' }))
  }, [user])

  const verifyEmail = useCallback(
    async (otp: string) => {
      if (!user) return { error: { message: 'Not signed in' } }
      const result = await call(() => authClient.emailOtp.verifyEmail({ email: user.email, otp }))
      if (result.error) return result
      const status = await bootstrap()
      setAccountStatus(status)
      if (status === 'verify_required' || status === 'error') {
        return { error: { message: 'Email verified, but your boards could not be restored yet. Please reload.' } }
      }
      return { error: null }
    },
    [user]
  )

  return (
    <AuthContext.Provider
      value={{
        user,
        loading: isPending || bootstrapping || (Boolean(sessionUserId) && !user),
        accountStatus,
        signIn,
        signUp,
        signInWithGoogle,
        signOut,
        resetPassword,
        completePasswordReset,
        sendVerificationCode,
        verifyEmail,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
