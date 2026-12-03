'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState, ReactNode } from 'react'
import Script from 'next/script'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/db'
import { CheckCircle2, Loader2, Clock } from 'lucide-react'
import { useAuth } from '@/contexts/auth-context'
import type { Database } from '@/lib/db-types'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'

// ---------------------------------------------------------------------------
// Billing provider — the ONLY Paddle integration in the app.
//
//  - Loads + initialises Paddle.js (sandbox or production)
//  - Exposes the signed-in user's plan (read-only; written by the webhook)
//  - openCheckout(): opens the Paddle overlay for the signed-in user, or sends
//    signed-out visitors to /signup?plan=pro
//  - After checkout.completed: shows "Activating Pro…" and polls entitlements
//    until the webhook has flipped the plan
//  - openPortal(): opens the Paddle customer portal (cancel, card, invoices)
// ---------------------------------------------------------------------------

type Plan = 'free' | 'pro'
type ActivationPhase = 'idle' | 'activating' | 'active' | 'delayed'

interface BillingContextType {
    /** Paddle.js loaded and initialised */
    isLoaded: boolean
    /** null while loading or signed out */
    plan: Plan | null
    /** Increments whenever the plan changes, use as a refresh trigger */
    planVersion: number
    /** True when the plan comes from a Paddle subscription (so there is a portal to open).
     *  False for Free and for Pro granted by an admin. */
    hasSubscription: boolean
    openCheckout: () => void
    openPortal: () => Promise<void>
    refreshPlan: () => Promise<Plan | null>
}

const BillingContext = createContext<BillingContextType>({
    isLoaded: false,
    plan: null,
    planVersion: 0,
    hasSubscription: false,
    openCheckout: () => {},
    openPortal: async () => {},
    refreshPlan: async () => null,
})

export function usePaddle() {
    return useContext(BillingContext)
}

const CLIENT_TOKEN = process.env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN
const PRICE_ID = process.env.NEXT_PUBLIC_PADDLE_PRICE_ID
const ENVIRONMENT = process.env.NEXT_PUBLIC_PADDLE_ENVIRONMENT === 'production' ? 'production' : 'sandbox'

const POLL_INTERVAL_MS = 2000
const POLL_TIMEOUT_MS = 60000

// Paddle.Initialize may only be called once per page load (StrictMode runs
// effects twice, and the script onLoad + effect can both fire).
let paddleInitialised = false

export function PaddleProvider({ children }: { children: ReactNode }) {
    const { user } = useAuth()
    const router = useRouter()
    const [supabase] = useState(() => createClient())

    const [isLoaded, setIsLoaded] = useState(false)
    const [plan, setPlan] = useState<Plan | null>(null)
    const [planVersion, setPlanVersion] = useState(0)
    const [hasSubscription, setHasSubscription] = useState(false)
    const [phase, setPhase] = useState<ActivationPhase>('idle')
    const pollTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
    const planRef = useRef<Plan | null>(null)

    // ---- plan -------------------------------------------------------------
    const refreshPlan = useCallback(async (): Promise<Plan | null> => {
        if (!user) {
            planRef.current = null
            setPlan(null)
            setHasSubscription(false)
            return null
        }
        const { data, error } = await supabase
            .from('entitlements')
            .select('plan, paddle_subscription_id')
            .eq('user_id', user.id)
            .maybeSingle()
        if (error) {
            console.error('Failed to load plan', error)
            return null
        }
        const next: Plan = data?.plan === 'pro' ? 'pro' : 'free'
        if (planRef.current !== null && planRef.current !== next) setPlanVersion(v => v + 1)
        planRef.current = next
        setPlan(next)
        setHasSubscription(!!data?.paddle_subscription_id)
        return next
    }, [supabase, user])

    useEffect(() => {
        refreshPlan()
    }, [refreshPlan])

    // ---- activation polling after checkout ---------------------------------
    const stopPolling = () => {
        if (pollTimer.current) clearTimeout(pollTimer.current)
        pollTimer.current = null
    }

    const startActivationPolling = useCallback(() => {
        stopPolling()
        setPhase('activating')
        const startedAt = Date.now()
        const tick = async () => {
            const current = await refreshPlan()
            if (current === 'pro') {
                setPhase('active')
                return
            }
            if (Date.now() - startedAt > POLL_TIMEOUT_MS) {
                setPhase('delayed')
                return
            }
            pollTimer.current = setTimeout(tick, POLL_INTERVAL_MS)
        }
        pollTimer.current = setTimeout(tick, POLL_INTERVAL_MS)
    }, [refreshPlan])

    useEffect(() => stopPolling, [])

    // Keep the latest handler reachable from Paddle's one-time eventCallback.
    const onCheckoutCompleted = useRef<() => void>(() => {})
    onCheckoutCompleted.current = () => {
        // Close Paddle's own success screen and show ours.
        setTimeout(() => (window as any).Paddle?.Checkout?.close?.(), 1500)
        startActivationPolling()
    }

    // ---- Paddle.js init ----------------------------------------------------
    const initPaddle = useCallback(() => {
        const Paddle = (window as any).Paddle
        if (!Paddle || !CLIENT_TOKEN) return
        if (!paddleInitialised) {
            // Must be set BEFORE Initialize; production is Paddle's default.
            if (ENVIRONMENT === 'sandbox') Paddle.Environment.set('sandbox')
            Paddle.Initialize({
                token: CLIENT_TOKEN,
                eventCallback: (event: { name?: string }) => {
                    if (event?.name === 'checkout.completed') onCheckoutCompleted.current()
                },
            })
            paddleInitialised = true
        }
        setIsLoaded(true)
    }, [])

    useEffect(() => {
        // Script may already be cached/loaded on client-side navigation.
        initPaddle()
    }, [initPaddle])

    // ---- actions -----------------------------------------------------------
    const openCheckout = useCallback(() => {
        if (!user) {
            router.push('/signup?plan=pro')
            return
        }
        const Paddle = (window as any).Paddle
        if (!Paddle || !isLoaded || !PRICE_ID) {
            console.error('Paddle checkout unavailable', { loaded: isLoaded, hasPrice: !!PRICE_ID })
            window.alert('Checkout is unavailable right now. Please try again in a moment, or email support@threelanes.app.')
            return
        }
        Paddle.Checkout.open({
            items: [{ priceId: PRICE_ID, quantity: 1 }],
            customer: user.email ? { email: user.email } : undefined,
            // Forwarded to every webhook for this subscription so the handler
            // knows which user to upgrade.
            customData: { userId: user.id },
            settings: { displayMode: 'overlay', allowLogout: false },
        })
    }, [user, isLoaded, router])

    const openPortal = useCallback(async () => {
        try {
            const res = await fetch('/api/billing/portal', { method: 'POST' })
            const body = await res.json().catch(() => ({}))
            if (!res.ok || !body.url) throw new Error(body.error || `HTTP ${res.status}`)
            window.location.href = body.url
        } catch (e) {
            console.error('Failed to open billing portal', e)
            const message = e instanceof Error && e.message && !e.message.startsWith('HTTP ')
                ? e.message
                : 'Could not open billing right now. Please email support@threelanes.app and we will help.'
            window.alert(message)
        }
    }, [])

    return (
        <BillingContext.Provider value={{ isLoaded, plan, planVersion, hasSubscription, openCheckout, openPortal, refreshPlan }}>
            <Script
                src="https://cdn.paddle.com/paddle/v2/paddle.js"
                strategy="afterInteractive"
                onLoad={initPaddle}
            />
            {children}
            <ActivationDialog phase={phase} onClose={() => { stopPolling(); setPhase('idle') }} />
        </BillingContext.Provider>
    )
}

function ActivationDialog({ phase, onClose }: { phase: ActivationPhase; onClose: () => void }) {
    const open = phase !== 'idle'
    return (
        <Dialog open={open} onOpenChange={o => { if (!o && phase !== 'activating') onClose() }}>
            <DialogContent className="sm:max-w-md">
                {phase === 'activating' && (
                    <DialogHeader className="items-center text-center">
                        <Loader2 className="h-10 w-10 animate-spin text-primary mb-2" />
                        <DialogTitle>Activating Pro…</DialogTitle>
                        <DialogDescription>Payment received. This usually takes a few seconds.</DialogDescription>
                    </DialogHeader>
                )}
                {phase === 'active' && (
                    <>
                        <DialogHeader className="items-center text-center">
                            <CheckCircle2 className="h-10 w-10 text-green-500 mb-2" />
                            <DialogTitle>You&apos;re on Pro</DialogTitle>
                            <DialogDescription>Thanks for supporting ThreeLanes. Create as many boards as you need.</DialogDescription>
                        </DialogHeader>
                        <DialogFooter className="sm:justify-center">
                            <Button onClick={onClose}>Start using Pro</Button>
                        </DialogFooter>
                    </>
                )}
                {phase === 'delayed' && (
                    <>
                        <DialogHeader className="items-center text-center">
                            <Clock className="h-10 w-10 text-yellow-500 mb-2" />
                            <DialogTitle>Almost there</DialogTitle>
                            <DialogDescription>
                                Your payment went through, but Pro is taking longer than usual to switch on.
                                Refresh in a minute. If it still says Free, email support@threelanes.app and we&apos;ll sort it right away.
                            </DialogDescription>
                        </DialogHeader>
                        <DialogFooter className="sm:justify-center">
                            <Button variant="outline" onClick={() => window.location.reload()}>Refresh</Button>
                            <Button onClick={onClose}>Close</Button>
                        </DialogFooter>
                    </>
                )}
            </DialogContent>
        </Dialog>
    )
}
