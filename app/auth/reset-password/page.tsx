'use client'

import { Suspense, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { useAuth } from '@/contexts/auth-context'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { CheckCircle, Loader2 } from 'lucide-react'

// Password reset with an emailed 6-digit code (Neon Auth email OTP):
//   1. enter email → code sent   2. enter code + new password → signed in
function ResetPasswordContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { resetPassword, completePasswordReset, signIn } = useAuth()

  const [email, setEmail] = useState(searchParams.get('email') ?? '')
  const [codeSent, setCodeSent] = useState(searchParams.get('sent') === '1')
  const [otp, setOtp] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [success, setSuccess] = useState(false)

  const sendCode = async (e?: React.FormEvent) => {
    e?.preventDefault()
    setFormError(null)
    setSubmitting(true)
    const { error } = await resetPassword(email.trim())
    setSubmitting(false)
    if (error) setFormError(error.message)
    else setCodeSent(true)
  }

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)
    if (password !== confirmPassword) {
      setFormError('Passwords do not match.')
      return
    }
    setSubmitting(true)
    const { error } = await completePasswordReset(email.trim(), otp.trim(), password)
    if (error) {
      setSubmitting(false)
      setFormError(error.code === 'INVALID_OTP' ? 'That code is not valid or has expired.' : error.message)
      return
    }
    setSuccess(true)
    const { error: signInError } = await signIn(email.trim(), password)
    setTimeout(() => router.replace(signInError ? '/signin' : '/board'), 1500)
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mb-2">
            <h1 className="text-3xl font-bold mb-1">ThreeLanes</h1>
            <p className="text-sm text-muted-foreground">Kanban without the clutter</p>
          </div>
          <CardTitle>{success ? 'Password updated' : 'Reset your password'}</CardTitle>
          <CardDescription>
            {success
              ? 'Your password has been updated'
              : codeSent
                ? `Enter the 6-digit code we sent to ${email}`
                : "We'll email you a 6-digit code"}
          </CardDescription>
        </CardHeader>

        <CardContent>
          {success ? (
            <div className="flex flex-col items-center gap-3 py-4 text-center">
              <CheckCircle className="h-10 w-10 text-green-500" />
              <p className="text-sm text-muted-foreground">Signing you in…</p>
            </div>
          ) : !codeSent ? (
            <form onSubmit={sendCode} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
              </div>
              {formError && (
                <Alert variant="destructive">
                  <AlertDescription>{formError}</AlertDescription>
                </Alert>
              )}
              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Send code
              </Button>
              <p className="text-center text-sm text-muted-foreground">
                <Link href="/signin" className="underline">Back to sign in</Link>
              </p>
            </form>
          ) : (
            <form onSubmit={handleReset} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="otp">Code</Label>
                <Input
                  id="otp"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  placeholder="123456"
                  required
                  autoFocus
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">New password</Label>
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  required
                  minLength={8}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirmPassword">Confirm new password</Label>
                <Input
                  id="confirmPassword"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repeat your new password"
                  required
                  minLength={8}
                />
              </div>
              {formError && (
                <Alert variant="destructive">
                  <AlertDescription>{formError}</AlertDescription>
                </Alert>
              )}
              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Updating…
                  </>
                ) : (
                  'Update password'
                )}
              </Button>
              <Button type="button" variant="ghost" className="w-full" disabled={submitting} onClick={() => sendCode()}>
                Send a new code
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordContent />
    </Suspense>
  )
}
