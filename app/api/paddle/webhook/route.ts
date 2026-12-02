import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import {
  HANDLED_EVENTS,
  PaddleSubscriptionEvent,
  entitlementFromEvent,
  shouldApply,
  verifyPaddleSignature,
} from '@/lib/paddle-webhook'

// ---------------------------------------------------------------------------
// Paddle Billing webhook handler
//
// Required env vars:
//   PADDLE_WEBHOOK_SECRET     — Paddle dashboard → Developer tools → Notifications
//   SUPABASE_SERVICE_ROLE_KEY — writes entitlements (bypasses RLS)
//
// Subscribe the destination to: subscription.created, .activated, .updated,
// .canceled, .past_due, .paused, .resumed
//
// The plan is derived from the subscription's *status* (active / trialing /
// past_due → pro; paused / canceled → free), so every event type is handled
// the same way and out-of-order delivery is safe (older events are ignored).
// ---------------------------------------------------------------------------

export const dynamic = 'force-dynamic'

function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  )
}

function isSignatureValid(rawBody: string, header: string): boolean {
  const secret = process.env.PADDLE_WEBHOOK_SECRET
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      console.error('PADDLE_WEBHOOK_SECRET is required in production')
      return false
    }
    console.warn('PADDLE_WEBHOOK_SECRET not set; skipping signature verification outside production')
    return true
  }
  return verifyPaddleSignature(rawBody, header, secret)
}

export async function POST(request: NextRequest) {
  const rawBody = await request.text()
  const signatureHeader = request.headers.get('Paddle-Signature') ?? ''

  if (!isSignatureValid(rawBody, signatureHeader)) {
    console.error('Paddle webhook: invalid signature')
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 })
  }

  let event: PaddleSubscriptionEvent
  try {
    event = JSON.parse(rawBody)
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const eventType = event.event_type ?? ''
  if (!HANDLED_EVENTS.has(eventType)) {
    return NextResponse.json({ received: true, note: 'Event type not handled' })
  }

  const update = entitlementFromEvent(event)
  if (!update) {
    console.error('Paddle webhook: malformed subscription payload', { eventType, eventId: event.event_id })
    return NextResponse.json({ received: true, note: 'Malformed payload' })
  }

  const supabase = createAdminClient()

  // Identify the user: custom_data.userId (set at checkout), falling back to
  // an existing row holding this subscription id.
  let userId = event.data?.custom_data?.userId
  if (!userId) {
    const { data: bySub, error } = await supabase
      .from('entitlements')
      .select('user_id')
      .eq('paddle_subscription_id', update.paddle_subscription_id)
      .maybeSingle()
    if (error) {
      console.error('Paddle webhook: lookup by subscription failed', error)
      return NextResponse.json({ error: 'DB error' }, { status: 500 })
    }
    userId = bySub?.user_id
  }

  if (!userId) {
    // Nothing we can map this to. 200 so Paddle doesn't retry forever; the log
    // line is the trigger for manual follow-up (admin → grant Pro).
    console.error('Paddle webhook: could not identify user', {
      eventType,
      eventId: event.event_id,
      subscriptionId: update.paddle_subscription_id,
      customerId: update.paddle_customer_id,
    })
    return NextResponse.json({ received: true, warning: 'User not identified' })
  }

  const { data: existing, error: readError } = await supabase
    .from('entitlements')
    .select('plan, paddle_subscription_id, paddle_event_at')
    .eq('user_id', userId)
    .maybeSingle()

  if (readError) {
    console.error('Paddle webhook: failed to read entitlement', readError)
    return NextResponse.json({ error: 'DB error' }, { status: 500 })
  }

  if (!shouldApply(existing, update)) {
    console.log('Paddle webhook: ignoring stale/superseded event', {
      eventType, eventId: event.event_id, userId, subscriptionId: update.paddle_subscription_id,
    })
    return NextResponse.json({ received: true, note: 'Stale event ignored' })
  }

  const { error: writeError } = await supabase
    .from('entitlements')
    .upsert({ user_id: userId, ...update }, { onConflict: 'user_id' })

  if (writeError) {
    console.error('Paddle webhook: failed to upsert entitlement', writeError)
    return NextResponse.json({ error: 'DB error' }, { status: 500 })
  }

  console.log(
    `Paddle webhook: ${eventType} → user ${userId} plan=${update.plan} status=${update.subscription_status} (sub ${update.paddle_subscription_id})`,
  )
  return NextResponse.json({ received: true })
}
