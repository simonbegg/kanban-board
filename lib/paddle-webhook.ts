import crypto from 'crypto'

// ---------------------------------------------------------------------------
// Pure helpers for the Paddle Billing webhook (kept separate for unit tests).
// ---------------------------------------------------------------------------

/** Max age of a signed webhook before we treat it as a replay. */
export const SIGNATURE_TOLERANCE_SECONDS = 300

/**
 * Verify a Paddle-Signature header: `ts=<unix>;h1=<hex>[;h1=<hex>...]`.
 * HMAC-SHA256 over `${ts}:${rawBody}`. Multiple h1 values may be present
 * while a secret is being rotated — any match is accepted.
 */
export function verifyPaddleSignature(
  rawBody: string,
  header: string,
  secret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): boolean {
  let ts: string | undefined
  const hashes: string[] = []
  for (const segment of header.split(';')) {
    const idx = segment.indexOf('=')
    if (idx === -1) continue
    const key = segment.slice(0, idx).trim()
    const value = segment.slice(idx + 1).trim()
    if (key === 'ts') ts = value
    else if (key === 'h1') hashes.push(value)
  }
  if (!ts || hashes.length === 0 || !/^\d+$/.test(ts)) return false
  if (Math.abs(nowSeconds - Number(ts)) > SIGNATURE_TOLERANCE_SECONDS) return false

  const expected = crypto.createHmac('sha256', secret).update(`${ts}:${rawBody}`).digest()
  return hashes.some(h => {
    if (!/^[0-9a-f]+$/i.test(h)) return false
    const received = Buffer.from(h, 'hex')
    return received.length === expected.length && crypto.timingSafeEqual(received, expected)
  })
}

/**
 * Subscription statuses that grant Pro. `past_due` keeps Pro while Paddle
 * retries the payment (dunning); if dunning fails Paddle cancels the
 * subscription and we receive `subscription.canceled`.
 */
const PRO_STATUSES = new Set(['active', 'trialing', 'past_due'])

export function planForStatus(status: string | undefined | null): 'free' | 'pro' {
  return status && PRO_STATUSES.has(status) ? 'pro' : 'free'
}

export const HANDLED_EVENTS = new Set([
  'subscription.created',
  'subscription.activated',
  'subscription.updated',
  'subscription.canceled',
  'subscription.past_due',
  'subscription.paused',
  'subscription.resumed',
])

export interface PaddleSubscriptionEvent {
  event_id?: string
  event_type?: string
  occurred_at?: string
  data?: {
    id?: string
    status?: string
    customer_id?: string
    custom_data?: { userId?: string } | null
    current_billing_period?: { starts_at?: string; ends_at?: string } | null
    scheduled_change?: { action?: string; effective_at?: string } | null
  }
}

export interface EntitlementUpdate {
  plan: 'free' | 'pro'
  paddle_subscription_id: string
  paddle_customer_id: string | null
  subscription_status: string
  current_period_end: string | null
  cancel_at_period_end: boolean
  paddle_event_at: string
  updated_at: string
}

/** Map a subscription.* event to the entitlement row fields it implies. */
export function entitlementFromEvent(event: PaddleSubscriptionEvent, now = new Date()): EntitlementUpdate | null {
  const sub = event.data
  if (!sub?.id || !sub.status) return null
  return {
    plan: planForStatus(sub.status),
    paddle_subscription_id: sub.id,
    paddle_customer_id: sub.customer_id ?? null,
    subscription_status: sub.status,
    current_period_end: sub.current_billing_period?.ends_at ?? null,
    cancel_at_period_end: sub.scheduled_change?.action === 'cancel',
    paddle_event_at: event.occurred_at ?? now.toISOString(),
    updated_at: now.toISOString(),
  }
}

/**
 * Should an incoming event be applied to the existing row?
 *  - Ignore events older than the last one applied (Paddle doesn't guarantee order).
 *  - Ignore events for a *different* subscription that would downgrade a user
 *    who currently has a Pro subscription (e.g. a late cancel for an old sub
 *    after they resubscribed).
 */
export function shouldApply(
  existing: { plan?: string | null; paddle_subscription_id?: string | null; paddle_event_at?: string | null } | null,
  update: EntitlementUpdate,
): boolean {
  if (!existing) return true
  if (existing.paddle_event_at && Date.parse(update.paddle_event_at) < Date.parse(existing.paddle_event_at)) {
    return false
  }
  if (
    existing.plan === 'pro' &&
    existing.paddle_subscription_id &&
    existing.paddle_subscription_id !== update.paddle_subscription_id &&
    update.plan === 'free'
  ) {
    return false
  }
  return true
}
