'use client'

import { useAuth } from '@/contexts/auth-context'
import { useRouter } from 'next/navigation'
import { SiteHeader } from '@/components/site-header'
import { SiteFooter } from '@/components/site-footer'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { usePaddle } from '@/components/paddle-provider'
import { FREE_FEATURES, PRO_FEATURES, PRO_PRICE_AMOUNT } from '@/lib/plans'
import { Crown, Layout, CheckCircle } from 'lucide-react'

export default function PricingPage() {
  const { openCheckout, openPortal, plan, hasSubscription, isLoaded } = usePaddle()
  const { user, loading } = useAuth()
  const router = useRouter()

  const isPro = plan === 'pro'
  // Pro granted by an admin has no Paddle subscription, so there is no billing to manage.
  const isComplimentaryPro = isPro && !hasSubscription
  const proButtonDisabled = loading || isComplimentaryPro || (!!user && (!isLoaded || plan === null))

  const handleUpgrade = () => {
    if (loading) return
    if (isPro) {
      openPortal()
      return
    }
    // Signed-out visitors are sent to /signup?plan=pro by openCheckout
    openCheckout()
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <SiteHeader />

      {/* Hero Section */}
      <section className="container mx-auto px-4 sm:px-6 py-12 md:py-20">
        <div className="text-center max-w-3xl mx-auto mb-12">
          <h1 className="text-4xl md:text-5xl font-bold mb-4">
            Upgrade to ThreeLanes Pro
          </h1>
          <p className="text-xl text-muted-foreground">
            Unlock the full power of ThreeLanes with Pro.
          </p>
        </div>

        {/* Pricing Cards */}
        <div className="grid md:grid-cols-2 gap-6 max-w-5xl mx-auto">
          {/* Free Plan */}
          <Card className="relative">
            <CardContent className="pt-6">
              <div className="text-center">
                <Layout className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
                <h3 className="text-xl font-semibold mb-2">Free</h3>
                <p className="text-3xl font-bold mb-4">$0<span className="text-lg font-normal text-muted-foreground">/month</span></p>
                <Badge variant="secondary" className="mb-4">For Individuals</Badge>
              </div>

              <Separator className="my-6" />

              <div className="space-y-3">
                {FREE_FEATURES.map(f => (
                  <FeatureItem key={f} icon={<CheckCircle className="w-4 h-4" />} text={f} />
                ))}
              </div>

              <Button
                variant="outline"
                className="w-full mt-6"
                onClick={() => router.push(user ? '/board' : '/signup')}
              >
                {user ? 'Go to my board' : 'Get Started Free'}
              </Button>
            </CardContent>
          </Card>

          {/* Pro Plan */}
          <Card className="relative border-primary ring-2 ring-primary">
            <CardContent className="pt-6">
              <div className="absolute -top-3 left-1/2 transform -translate-x-1/2">
                <Badge className="bg-primary text-primary-foreground">
                  <Crown className="w-3 h-3 mr-1" />
                  RECOMMENDED
                </Badge>
              </div>

              <div className="text-center">
                <Crown className="w-12 h-12 mx-auto mb-4 text-yellow-500" />
                <h3 className="text-xl font-semibold mb-2">Pro</h3>
                <p className="text-3xl font-bold mb-4">{PRO_PRICE_AMOUNT}<span className="text-lg font-normal text-muted-foreground">/month</span></p>
                <Badge variant="default" className="mb-4">Best Value</Badge>
              </div>

              <Separator className="my-6" />

              <div className="space-y-3">
                {PRO_FEATURES.map(f => (
                  <FeatureItem key={f} icon={<CheckCircle className="w-4 h-4" />} text={f} />
                ))}
              </div>

              <Button
                className="w-full mt-6"
                onClick={handleUpgrade}
                disabled={proButtonDisabled}
              >
                {isComplimentaryPro ? "You're on Pro" : isPro ? 'Manage billing' : 'Upgrade to Pro'}
              </Button>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* FAQ Section */}
      <section className="container mx-auto px-4 sm:px-6 py-12 md:py-20 bg-muted/30">
        <div className="max-w-4xl mx-auto">
          <h2 className="text-3xl font-bold text-center mb-12">
            Frequently Asked Questions
          </h2>
          <div className="space-y-4">
            <FAQItem
              question="Can I change my plan anytime?"
              answer="Yes. Upgrading takes effect immediately. If you cancel, you keep Pro until the end of the period you've paid for, then move to Free."
            />
            <FAQItem
              question="What happens to my data if I downgrade?"
              answer="Nothing is deleted. You keep all your boards and tasks, but you won't be able to create new boards or tasks beyond the Free limits until you're back under them."
            />
            <FAQItem
              question="Do you offer refunds?"
              answer="Yes — we offer an unconditional 30-day money-back guarantee on your first Pro purchase. Email support@threelanes.app with your Paddle order ID to request a refund."
            />
            <FAQItem
              question="What payment methods do you accept?"
              answer="Payments are processed securely by Paddle, our merchant of record. Paddle accepts all major credit and debit cards."
            />
            <FAQItem
              question="Can I cancel anytime?"
              answer="Yes. Choose Manage billing in your account menu to cancel, update your card or download invoices. Your Pro access continues until the end of the current billing period."
            />
          </div>
        </div>
      </section>

      {/* Contact Support */}
      <section className="container mx-auto px-4 sm:px-6 py-12 md:py-16">
        <div className="text-center max-w-2xl mx-auto">
          <h3 className="text-2xl font-bold mb-4">Need Help?</h3>
          <p className="text-muted-foreground mb-6">
            Our support team is here to answer any questions about upgrading to Pro.
          </p>
          <Button variant="outline" onClick={() => window.location.href = 'mailto:support@threelanes.app'}>
            Contact Support
          </Button>
        </div>
      </section>

      <SiteFooter />
    </div>
  )
}

function FeatureItem({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <div className="flex items-center gap-3">
      <div className="text-primary">{icon}</div>
      <span className="text-sm">{text}</span>
    </div>
  )
}

function FAQItem({ question, answer }: { question: string; answer: string }) {
  return (
    <div className="border rounded-lg p-6 bg-background">
      <h5 className="font-semibold mb-2 text-lg">{question}</h5>
      <p className="text-muted-foreground">{answer}</p>
    </div>
  )
}
