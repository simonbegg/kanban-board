// @vitest-environment node
import crypto from 'crypto'
import { describe, it, expect } from 'vitest'
import {
  verifyPaddleSignature,
  planForStatus,
  entitlementFromEvent,
  shouldApply,
  SIGNATURE_TOLERANCE_SECONDS,
} from './paddle-webhook'

const SECRET = 'pdl_ntfset_test_secret'
const body = JSON.stringify({ event_type: 'subscription.activated', data: { id: 'sub_1' } })
const sign = (ts: number, raw = body, secret = SECRET) =>
  crypto.createHmac('sha256', secret).update(`${ts}:${raw}`).digest('hex')

describe('verifyPaddleSignature', () => {
  const now = 1_800_000_000

  it('accepts a valid signature', () => {
    expect(verifyPaddleSignature(body, `ts=${now};h1=${sign(now)}`, SECRET, now)).toBe(true)
  })

  it('rejects a tampered body', () => {
    expect(verifyPaddleSignature(body + ' ', `ts=${now};h1=${sign(now)}`, SECRET, now)).toBe(false)
  })

  it('rejects the wrong secret', () => {
    expect(verifyPaddleSignature(body, `ts=${now};h1=${sign(now, body, 'other')}`, SECRET, now)).toBe(false)
  })

  it('rejects stale timestamps (replay)', () => {
    const old = now - SIGNATURE_TOLERANCE_SECONDS - 1
    expect(verifyPaddleSignature(body, `ts=${old};h1=${sign(old)}`, SECRET, now)).toBe(false)
  })

  it('accepts any of multiple h1 values (secret rotation)', () => {
    const header = `ts=${now};h1=${sign(now, body, 'old-secret')};h1=${sign(now)}`
    expect(verifyPaddleSignature(body, header, SECRET, now)).toBe(true)
  })

  it('rejects malformed headers', () => {
    expect(verifyPaddleSignature(body, '', SECRET, now)).toBe(false)
    expect(verifyPaddleSignature(body, `ts=${now}`, SECRET, now)).toBe(false)
    expect(verifyPaddleSignature(body, `ts=${now};h1=zz`, SECRET, now)).toBe(false)
    expect(verifyPaddleSignature(body, `ts=${now};h1=abcd`, SECRET, now)).toBe(false)
  })
})

describe('planForStatus', () => {
  it.each([
    ['active', 'pro'],
    ['trialing', 'pro'],
    ['past_due', 'pro'],
    ['paused', 'free'],
    ['canceled', 'free'],
    [undefined, 'free'],
  ])('%s → %s', (status, plan) => {
    expect(planForStatus(status as string | undefined)).toBe(plan)
  })
})

describe('entitlementFromEvent', () => {
  it('maps a subscription payload', () => {
    const update = entitlementFromEvent({
      event_type: 'subscription.updated',
      occurred_at: '2026-12-01T10:00:00Z',
      data: {
        id: 'sub_1',
        status: 'active',
        customer_id: 'ctm_1',
        current_billing_period: { starts_at: '2026-12-01T00:00:00Z', ends_at: '2027-01-01T00:00:00Z' },
        scheduled_change: { action: 'cancel', effective_at: '2027-01-01T00:00:00Z' },
      },
    })
    expect(update).toMatchObject({
      plan: 'pro',
      paddle_subscription_id: 'sub_1',
      paddle_customer_id: 'ctm_1',
      subscription_status: 'active',
      current_period_end: '2027-01-01T00:00:00Z',
      cancel_at_period_end: true,
      paddle_event_at: '2026-12-01T10:00:00Z',
    })
  })

  it('returns null without id or status', () => {
    expect(entitlementFromEvent({ data: { id: 'sub_1' } })).toBeNull()
    expect(entitlementFromEvent({ data: { status: 'active' } })).toBeNull()
  })
})

describe('shouldApply', () => {
  const update = (over: Partial<ReturnType<typeof entitlementFromEvent> & object> = {}) => ({
    ...entitlementFromEvent({
      occurred_at: '2026-12-01T10:00:00Z',
      data: { id: 'sub_1', status: 'active' },
    })!,
    ...over,
  })

  it('applies when there is no row', () => {
    expect(shouldApply(null, update())).toBe(true)
  })

  it('ignores events older than the last applied one', () => {
    expect(
      shouldApply({ plan: 'pro', paddle_subscription_id: 'sub_1', paddle_event_at: '2026-12-01T11:00:00Z' }, update()),
    ).toBe(false)
  })

  it('applies newer events', () => {
    expect(
      shouldApply({ plan: 'pro', paddle_subscription_id: 'sub_1', paddle_event_at: '2026-12-01T09:00:00Z' }, update({ plan: 'free' })),
    ).toBe(true)
  })

  it('does not let an old subscription downgrade a user on a new one', () => {
    expect(
      shouldApply(
        { plan: 'pro', paddle_subscription_id: 'sub_new', paddle_event_at: null },
        update({ paddle_subscription_id: 'sub_old', plan: 'free' }),
      ),
    ).toBe(false)
  })

  it('lets a new subscription replace a free row', () => {
    expect(
      shouldApply({ plan: 'free', paddle_subscription_id: 'sub_old', paddle_event_at: null }, update({ paddle_subscription_id: 'sub_new' })),
    ).toBe(true)
  })
})
