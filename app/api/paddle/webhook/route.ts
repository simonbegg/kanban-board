import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db-server'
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
//   DATABASE_URL              — writes entitlements (owner connection, bypasses RLS)
//
// Subscribe the destination to: subscription.created, .activated, .updated,
// .canceled, .past_due, .paused, .resumed
//
// The plan is derived from the subscription's *status* (active / trialing /
// past_due → pro; paused / canceled → free), so every event type is handled
// the same way and out-of-order delivery is safe (older events are ignored).
// ---------------------------------------------------------------------------

export const dynamic = 'force-dynamic'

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

  // Identify the user: custom_data.userId (set at checkout), falling back to
  // an existing row holding this subscription id.
  let userId = event.data?.custom_data?.userId
  if (!userId) {
    try {
      const [bySub] = await sql<{ user_id: string }>`
        select user_id from entitlements where paddle_subscription_id = ${update.paddle_subscription_id} limit 1`
      userId = bySub?.user_id
    } catch (error) {
      console.error('Paddle webhook: lookup by subscription failed', error)
      return NextResponse.json({ error: 'DB error' }, { status: 500 })
    }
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

  type Existing = { plan: string | null; paddle_subscription_id: string | null; paddle_event_at: string | null }
  let existing: Existing | null = null
  try {
    const rows = await sql<Existing>`
      select plan, paddle_subscription_id,
             to_char(paddle_event_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as paddle_event_at
        from entitlements where user_id = ${userId}::uuid`
    existing = rows[0] ?? null
  } catch (readError) {
    console.error('Paddle webhook: failed to read entitlement', readError)
    return NextResponse.json({ error: 'DB error' }, { status: 500 })
  }

  if (!shouldApply(existing, update)) {
    console.log('Paddle webhook: ignoring stale/superseded event', {
      eventType, eventId: event.event_id, userId, subscriptionId: update.paddle_subscription_id,
    })
    return NextResponse.json({ received: true, note: 'Stale event ignored' })
  }

  try {
    await sql`
      insert into entitlements (user_id, plan, paddle_subscription_id, paddle_customer_id, subscription_status,
                                current_period_end, cancel_at_period_end, paddle_event_at, updated_at)
      values (${userId}::uuid, ${update.plan}, ${update.paddle_subscription_id}, ${update.paddle_customer_id},
              ${update.subscription_status}, ${update.current_period_end}::timestamptz, ${update.cancel_at_period_end},
              ${update.paddle_event_at}::timestamptz, ${update.updated_at}::timestamptz)
      on conflict (user_id) do update set
        plan = excluded.plan,
        paddle_subscription_id = excluded.paddle_subscription_id,
        paddle_customer_id = excluded.paddle_customer_id,
        subscription_status = excluded.subscription_status,
        current_period_end = excluded.current_period_end,
        cancel_at_period_end = excluded.cancel_at_period_end,
        paddle_event_at = excluded.paddle_event_at,
        updated_at = excluded.updated_at`
  } catch (writeError) {
    console.error('Paddle webhook: failed to upsert entitlement', writeError)
    return NextResponse.json({ error: 'DB error' }, { status: 500 })
  }

  console.log(
    `Paddle webhook: ${eventType} → user ${userId} plan=${update.plan} status=${update.subscription_status} (sub ${update.paddle_subscription_id})`,
  )
  return NextResponse.json({ received: true })
}
