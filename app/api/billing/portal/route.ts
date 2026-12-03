import { NextResponse } from 'next/server'
import { getSessionUser } from '@/lib/auth/server'
import { sql } from '@/lib/db-server'

// ---------------------------------------------------------------------------
// POST /api/billing/portal
// Creates an authenticated Paddle customer-portal session for the signed-in
// user and returns its URL. In the portal they can cancel, update their card
// and download invoices — no in-app cancel flow needed.
//
// Requires PADDLE_API_KEY (server-side) and a paddle_customer_id on the user's
// entitlements row (written by the webhook).
// ---------------------------------------------------------------------------

export const dynamic = 'force-dynamic'

const PADDLE_API_BASE =
  process.env.NEXT_PUBLIC_PADDLE_ENVIRONMENT === 'production'
    ? 'https://api.paddle.com'
    : 'https://sandbox-api.paddle.com'

// Optional: your seller-specific portal link (Paddle dashboard → Checkout →
// Customer portal, looks like https://customer-portal.paddle.com/cpl_...).
// Customers sign in there by email. Used when no authenticated session can be
// created (no customer on file, API key missing, or Paddle API error).
const FALLBACK_PORTAL_URL = process.env.PADDLE_CUSTOMER_PORTAL_URL

function fallback(reason: string) {
  console.error(`billing/portal: ${reason}`)
  if (FALLBACK_PORTAL_URL) return NextResponse.json({ url: FALLBACK_PORTAL_URL, generic: true })
  return NextResponse.json(
    { error: 'Billing portal unavailable. Please email support@threelanes.app.' },
    { status: 503 },
  )
}

export async function POST() {
  const user = await getSessionUser()
  if (!user) {
    return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  }

  type Ent = { paddle_customer_id: string | null; paddle_subscription_id: string | null }
  let ent: Ent | undefined
  try {
    ;[ent] = await sql<Ent>`
      select paddle_customer_id, paddle_subscription_id from entitlements where user_id = ${user.id}::uuid`
  } catch (error) {
    console.error('billing/portal: failed to read entitlement', error)
    return NextResponse.json({ error: 'Could not load billing details' }, { status: 500 })
  }

  // No Paddle customer = never bought through Paddle (Free, or Pro granted by an
  // admin). There is no billing to manage, so say that rather than "unavailable".
  if (!ent?.paddle_customer_id) {
    return NextResponse.json(
      { error: "Your plan isn't billed through Paddle, so there's no billing to manage." },
      { status: 404 },
    )
  }

  const apiKey = process.env.PADDLE_API_KEY
  if (!apiKey) return fallback('PADDLE_API_KEY not set')

  const res = await fetch(`${PADDLE_API_BASE}/customers/${encodeURIComponent(ent.paddle_customer_id)}/portal-sessions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(
      ent.paddle_subscription_id ? { subscription_ids: [ent.paddle_subscription_id] } : {},
    ),
  })

  if (!res.ok) {
    return fallback(`Paddle API error ${res.status} ${await res.text().catch(() => '')}`)
  }

  const body = await res.json()
  const url: string | undefined = body?.data?.urls?.general?.overview
  if (!url) return fallback('no overview URL in Paddle response')

  return NextResponse.json({ url })
}
