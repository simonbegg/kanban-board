'use client'

import { useAuth } from "@/contexts/auth-context"
import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useState, Suspense } from "react"
import { UserMenu } from "@/components/auth/user-menu"
import { SupabaseKanbanBoard } from "@/components/supabase-kanban-board"
import { ThemeToggle } from "@/components/theme-toggle"
import { EmailSettings } from "@/components/email-settings"
import { UsageMeter } from "@/components/usage-meter"
import { ExportDataButtons } from "@/components/export-data-buttons"
import { usePaddle } from "@/components/paddle-provider"
import { PRO_PRICE_LABEL } from "@/lib/plans"
import { Crown, Settings } from "lucide-react"
import { Button } from "@/components/ui/button"
import Image from 'next/image'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"

function BoardPageContent() {
  const { user, loading } = useAuth()
  const router = useRouter()
  const searchParams = useSearchParams()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const { plan, planVersion, isLoaded: paddleLoaded, openCheckout } = usePaddle()

  useEffect(() => {
    if (!loading && !user) {
      router.push('/')
      return
    }
    // If the user navigated here mid-password-reset, send them back to complete it
    if (!loading && user && sessionStorage.getItem('password_reset_pending') === '1') {
      router.replace('/auth/reset-password')
    }
  }, [user, loading, router])

  // Go straight to checkout when the user arrived intending to buy Pro:
  //  ?checkout=pro                     — set by /signup and /signin with ?plan=pro
  //  sessionStorage plan_intent='pro'  — survives the Google OAuth round-trip
  useEffect(() => {
    if (!user || !plan || !paddleLoaded) return
    const intent = searchParams.get('checkout') === 'pro' || sessionStorage.getItem('plan_intent') === 'pro'
    if (!intent) return
    sessionStorage.removeItem('plan_intent')
    if (searchParams.get('checkout')) router.replace('/board')
    if (plan === 'free') openCheckout()
  }, [user, plan, paddleLoaded, searchParams, router, openCheckout])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-primary"></div>
          <p className="mt-4 text-muted-foreground">Loading...</p>
        </div>
      </div>
    )
  }

  if (!user) {
    return null
  }

  return (
    <div className="min-h-screen md:h-screen bg-background flex flex-col md:overflow-hidden">
      {/* Header */}
      <header className="border-b md:shrink-0">
        <div className="container mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Image
              src="/threelanes_logo.svg"
              alt="ThreeLanes"
              width={160}
              height={32}
              className="block dark:hidden"
              priority
            />
            <Image
              src="/threelanes_logo_white.svg"
              alt="ThreeLanes"
              width={160}
              height={32}
              className="hidden dark:block"
              priority
            />
            <span className="text-xs border border-dashed border-gray-700 dark:border-white ml-auto mt-1 tracking-wider font-light px-2 py-0.5 rounded-full ">Beta</span>

          </div>
          <div className="flex items-center gap-4">
            {plan === 'free' && (
              <Button size="sm" onClick={openCheckout} className="gap-1.5">
                <Crown className="h-4 w-4" />
                <span className="hidden sm:inline">Upgrade, {PRO_PRICE_LABEL}</span>
                <span className="sm:hidden">Upgrade</span>
              </Button>
            )}

            {/* Usage Meter */}
            {user && (
              <UsageMeter
                userId={user.id}
                compact={true}
                onUpgradeClick={openCheckout}
                refreshTrigger={planVersion}
              />
            )}

            <Popover open={settingsOpen} onOpenChange={setSettingsOpen}>
              <PopoverTrigger asChild>
                <Button variant="ghost" size="icon" title="Settings">
                  <Settings className="h-5 w-5" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-96" align="end">
                <div className="space-y-4">
                  {/* Email Settings */}
                  <EmailSettings />

                  {/* Export Data */}
                  <div className="border-t pt-4">
                    <h3 className="font-semibold mb-2">Export Your Data</h3>
                    <ExportDataButtons variant="buttons" />
                  </div>

                </div>
              </PopoverContent>
            </Popover>
            <ThemeToggle />
            <UserMenu />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="pt-4 md:flex-1 md:overflow-hidden">
        <div className="mx-auto max-w-7xl md:h-full px-6">
          <SupabaseKanbanBoard />
        </div>
      </main>

    </div>
  )
}

export default function BoardPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-primary"></div>
          <p className="mt-4 text-muted-foreground">Loading...</p>
        </div>
      </div>
    }>
      <BoardPageContent />
    </Suspense>
  )
}
