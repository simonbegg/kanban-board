'use client'

import { useState } from 'react'
import { useAuth } from '@/contexts/auth-context'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Loader2, MailCheck } from 'lucide-react'

// Shown when this email has boards from before the move to Neon but the new
// account's email is not verified yet. Verifying with an emailed code lets the
// server move those boards to this account (bootstrap_account).
export function ClaimAccountBanner() {
  const { user, accountStatus, sendVerificationCode, verifyEmail } = useAuth()
  const [sent, setSent] = useState(false)
  const [otp, setOtp] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!user || accountStatus !== 'verify_required') return null

  const send = async () => {
    setBusy(true)
    setError(null)
    const { error } = await sendVerificationCode()
    setBusy(false)
    if (error) setError(error.message)
    else setSent(true)
  }

  const verify = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { error } = await verifyEmail(otp.trim())
    if (error) {
      setBusy(false)
      setError(error.message)
      return
    }
    window.location.reload()
  }

  return (
    <Alert className="mb-4">
      <MailCheck className="h-4 w-4" />
      <AlertTitle>Restore your existing boards</AlertTitle>
      <AlertDescription className="space-y-3">
        <p>
          We found boards for {user.email} from before our recent upgrade. Verify this email address to bring them
          into this account.
        </p>
        {!sent ? (
          <Button size="sm" onClick={send} disabled={busy}>
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Email me a code
          </Button>
        ) : (
          <form onSubmit={verify} className="flex flex-wrap items-center gap-2">
            <Input
              className="w-36"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="6-digit code"
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              required
            />
            <Button size="sm" type="submit" disabled={busy}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Verify
            </Button>
            <Button size="sm" type="button" variant="ghost" onClick={send} disabled={busy}>
              Resend
            </Button>
          </form>
        )}
        {error && <p className="text-destructive text-sm">{error}</p>}
      </AlertDescription>
    </Alert>
  )
}
