'use client'

import { useAuth } from "@/contexts/auth-context"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { ArrowRight, Check, Gauge, LayoutGrid, Mail } from "lucide-react"
import { AuthForm } from "@/components/auth/auth-form"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { SiteHeader } from "@/components/site-header"
import { SiteFooter } from "@/components/site-footer"
import { DemoBoard } from "@/components/landing/demo-board"
import { FREE_FEATURES, PRO_FEATURES, PRO_PRICE_AMOUNT } from "@/lib/plans"

const CTA_LABEL = "Start free"

const BENEFITS = [
  {
    icon: Gauge,
    title: "Finish more, start less",
    body: "Doing is the only lane that matters today. Keep it short, and it's always obvious what to finish next.",
  },
  {
    icon: LayoutGrid,
    title: "A board for each part of life",
    body: "Home, work, the side project, the house move. Each gets its own three lanes, with colour-coded categories to tell tasks apart.",
  },
  {
    icon: Mail,
    title: "A nudge in your inbox",
    body: "Opt in to a daily or weekly email of what's waiting in To Do. Switch it off whenever you like.",
  },
]

const EXTRAS = [
  "Archive finished tasks",
  "Light and dark mode",
  "Works on phone and desktop",
  "Data stored in the EU",
]

const FAQS = [
  {
    q: "Who is ThreeLanes for?",
    a: "People who want to get their own stuff done: work tasks, life admin, side projects. Each account has its own private boards. It isn't a team tool, and there are no plans to bolt on the complexity that comes with one.",
  },
  {
    q: "Can I change or add columns?",
    a: "No, and that's the point. Every board has To Do, Doing and Done, so there's nothing to configure and no workflow to maintain. Use separate boards and colour-coded categories to organise things your way.",
  },
  {
    q: "What do I get for free?",
    a: "One board with up to 50 active tasks, plus the archive and email summaries. No card needed and no time limit. Upgrade to Pro when you need more boards.",
  },
  {
    q: "What happens if I cancel Pro?",
    a: "You keep Pro until the end of the period you've paid for, then move back to Free. Nothing is deleted: your boards and tasks stay where they are, you just can't create more than the Free limits allow.",
  },
  {
    q: "Is my data secure?",
    a: "Your boards are stored in Postgres in the EU (Frankfurt), connections are encrypted, and each account can only ever see its own data. Payments are handled by Paddle, so we never see your card details. We don't sell or share your data.",
  },
]

export default function Home() {
  const { user, loading } = useAuth()
  const router = useRouter()
  const [authDialogOpen, setAuthDialogOpen] = useState(false)
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin')

  useEffect(() => {
    if (user && !loading) {
      router.push('/board')
    }
  }, [user, loading, router])

  const openAuth = (mode: 'signin' | 'signup') => {
    setAuthMode(mode)
    setAuthDialogOpen(true)
  }

  // Signed-in users are sent to their board; everyone else gets the page straight away
  // (no full-screen spinner while the session check runs).
  if (user) {
    return null
  }

  const primaryCta = (className = "text-base px-8") => (
    <Button size="lg" onClick={() => openAuth('signup')} className={className}>
      {CTA_LABEL}
      <ArrowRight className="ml-2 h-5 w-5" />
    </Button>
  )

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader onSignIn={() => openAuth('signin')} onSignUp={() => openAuth('signup')} />

      <main>
        {/* Hero: promise, one action, then the product itself */}
        <section className="relative overflow-hidden">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 -top-40 h-[36rem] bg-[radial-gradient(ellipse_at_center,var(--color-primary)_0%,transparent_65%)] opacity-15 dark:opacity-10"
          />
          <div className="container relative mx-auto px-4 pt-16 pb-16 sm:px-6 sm:pt-24 sm:pb-24">
            <div className="mx-auto max-w-4xl text-center">
              <h1 className="font-special text-5xl leading-[1.05] text-balance sm:text-7xl lg:text-8xl">
                Kanban without the clutter
              </h1>
              <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground sm:text-xl">
                One simple board for your work, home and side projects. To Do, Doing, Done.
                Nothing to set up, so you can get on with the doing.
              </p>
              <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
                {primaryCta()}
                <Button size="lg" variant="outline" asChild className="text-base px-8">
                  <Link href="/pricing">See pricing</Link>
                </Button>
              </div>
              <p className="mt-4 text-sm text-muted-foreground">Free forever for one board. No card needed.</p>
            </div>

            <div className="mx-auto mt-14 max-w-6xl sm:mt-20">
              <DemoBoard />
            </div>
          </div>
        </section>

        {/* Why it works */}
        <section className="border-y bg-muted/40">
          <div className="container mx-auto px-4 py-20 sm:px-6 sm:py-28">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="text-3xl font-bold sm:text-4xl">Three lanes is all you need</h2>
              <p className="mt-4 text-lg text-muted-foreground">
                Most task apps grow until managing them is a job in itself. ThreeLanes stays small on purpose.
              </p>
            </div>
            <div className="mx-auto mt-14 grid max-w-5xl gap-6 md:grid-cols-3">
              {BENEFITS.map(({ icon: Icon, title, body }) => (
                <div key={title} className="rounded-2xl border bg-background p-6">
                  <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/15">
                    <Icon className="h-5 w-5 text-foreground" />
                  </div>
                  <h3 className="text-lg font-semibold">{title}</h3>
                  <p className="mt-2 text-muted-foreground">{body}</p>
                </div>
              ))}
            </div>
            <ul className="mx-auto mt-10 flex max-w-4xl flex-wrap justify-center gap-x-8 gap-y-3 text-sm text-muted-foreground">
              {EXTRAS.map(item => (
                <li key={item} className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-primary" /> {item}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Pricing snapshot */}
        <section className="container mx-auto px-4 py-20 sm:px-6 sm:py-28">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-bold sm:text-4xl">Free to start. Cheap to grow.</h2>
            <p className="mt-4 text-lg text-muted-foreground">
              Use one board for as long as you like. Go Pro when life needs more than one.
            </p>
          </div>
          <div className="mx-auto mt-12 grid max-w-3xl gap-6 md:grid-cols-2">
            <div className="flex flex-col rounded-2xl border p-8">
              <h3 className="text-lg font-semibold">Free</h3>
              <p className="mt-2"><span className="text-4xl font-bold">$0</span></p>
              <ul className="mt-6 flex-1 space-y-3">
                {FREE_FEATURES.map(f => (
                  <li key={f} className="flex items-start gap-2 text-muted-foreground">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> {f}
                  </li>
                ))}
              </ul>
              {primaryCta("mt-8 w-full text-base")}
            </div>
            <div className="flex flex-col rounded-2xl border-2 border-primary p-8">
              <h3 className="text-lg font-semibold">Pro</h3>
              <p className="mt-2">
                <span className="text-4xl font-bold">{PRO_PRICE_AMOUNT}</span>
                <span className="text-muted-foreground">/month</span>
              </p>
              <ul className="mt-6 flex-1 space-y-3">
                {PRO_FEATURES.map(f => (
                  <li key={f} className="flex items-start gap-2 text-muted-foreground">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> {f}
                  </li>
                ))}
              </ul>
              <Button size="lg" variant="outline" asChild className="mt-8 w-full text-base">
                <Link href="/pricing">Compare plans</Link>
              </Button>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="border-y bg-muted/40">
          <div className="container mx-auto px-4 py-20 sm:px-6 sm:py-28">
            <div className="mx-auto max-w-3xl">
              <h2 className="mb-10 text-center text-3xl font-bold sm:text-4xl">Questions</h2>
              <Accordion type="single" collapsible className="w-full">
                {FAQS.map((item, i) => (
                  <AccordionItem key={item.q} value={`faq-${i}`}>
                    <AccordionTrigger className="text-left text-lg">{item.q}</AccordionTrigger>
                    <AccordionContent className="text-base text-muted-foreground">{item.a}</AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </div>
          </div>
        </section>

        {/* The one closing call to action */}
        <section className="container mx-auto px-4 py-24 sm:px-6 sm:py-32">
          <div className="mx-auto max-w-4xl text-center">
            <p className="font-special text-4xl leading-tight sm:text-6xl md:text-7xl">
              Your tasks are waiting. Let&apos;s get them done.
            </p>
            <div className="mt-10 flex justify-center">
              {primaryCta()}
            </div>
            <p className="mt-4 text-sm text-muted-foreground">Free forever for one board. No card needed.</p>
          </div>
        </section>
      </main>

      <SiteFooter />

      <Dialog open={authDialogOpen} onOpenChange={setAuthDialogOpen}>
        <DialogContent className="sm:max-w-[500px] p-0">
          <DialogTitle className="sr-only">
            {authMode === 'signin' ? 'Sign In' : 'Sign Up'}
          </DialogTitle>
          <AuthForm initialMode={authMode} />
        </DialogContent>
      </Dialog>
    </div>
  )
}
