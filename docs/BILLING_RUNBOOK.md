# Billing runbook (Paddle)

How payments work in ThreeLanes and what to do when something needs a human.
Source of truth for code: `components/paddle-provider.tsx`, `app/api/paddle/webhook/route.ts`, `app/api/billing/portal/route.ts`, `lib/paddle-webhook.ts`.

## How it works

| Step | What happens |
|---|---|
| Upgrade | Free user clicks **Upgrade** (header, user menu, limit modal, or pricing page). Paddle overlay checkout opens with `customData.userId`. |
| Activate | Paddle sends `subscription.created` / `.activated`. The webhook sets `entitlements.plan = 'pro'` and stores the customer ID, subscription ID, status and period end. The app polls and shows "You're on Pro". |
| Manage | Pro users choose **Manage billing** in the user menu. A server route creates an authenticated Paddle portal link where they can cancel, change card or download invoices. |
| Cancel | Paddle keeps the subscription active until the period ends (`cancel_at_period_end = true`), then sends `subscription.canceled` and the webhook sets the plan to Free. |
| Failed renewal | Status becomes `past_due` and the user stays Pro while Paddle retries. If retries fail, Paddle cancels and the user drops to Free. |
| Downgrade | Nothing is deleted. Creating boards or tasks beyond Free limits is blocked. |

The plan is derived from the subscription **status**:
- `active`, `trialing` or `past_due` → Pro
- `paused` or `canceled` → Free

Events older than the last one applied are ignored, so out-of-order delivery is safe.

## Go-live checklist

1. **Supabase:** run `supabase/migrations/20261202_billing_launch.sql` in the SQL editor. It locks down `entitlements`, which currently lets users self-grant Pro.
2. **Paddle (live) → Catalog:** create the product and its $6/month price. Copy the price ID (`pri_…`).
3. **Paddle → Developer tools → Authentication:**
   - Create a client-side token (`live_…`).
   - Create an API key with permission to write **customer portal sessions** and read customers.
4. **Paddle → Developer tools → Notifications:** create a destination.
   - URL: `https://<your-domain>/api/paddle/webhook`
   - Events: `subscription.created`, `.activated`, `.updated`, `.canceled`, `.past_due`, `.paused`, `.resumed`
   - Copy the secret key.
5. **Paddle → Checkout → Checkout settings:**
   - Set the default payment link to `https://<your-domain>/pricing`.
   - Make sure your domain is approved.
6. **Vercel → Project → Environment variables (Production):**
   - `NEXT_PUBLIC_PADDLE_ENVIRONMENT=production`
   - `NEXT_PUBLIC_PADDLE_CLIENT_TOKEN=live_…`
   - `NEXT_PUBLIC_PADDLE_PRICE_ID=pri_…`
   - `PADDLE_WEBHOOK_SECRET=pdl_ntfset_…`
   - `PADDLE_API_KEY=pdl_live_apikey_…`
   - `SUPABASE_SERVICE_ROLE_KEY=…`
   - Optional: `PADDLE_CUSTOMER_PORTAL_URL=https://customer-portal.paddle.com/cpl_…`, a fallback if a portal session can't be created.
   - Redeploy afterwards: `NEXT_PUBLIC_*` values are baked in at build time.
7. **Sandbox rehearsal first:** set the same variables with sandbox values in Preview or local, then run the full loop:
   - Buy with test card `4242 4242 4242 4242`, any future expiry, CVC `100`. You should see "You're on Pro".
   - **Manage billing** → cancel. The account stays Pro until period end. To test right away, cancel immediately from the Paddle dashboard; the account should become Free.
8. **Live smoke test:** buy Pro with your own card, confirm it activates, then refund and cancel it (see below).

## Refund request

Policy: refunds are unconditional within 30 days of the first Pro purchase; renewals are excluded.

1. Find the customer in Paddle → Customers (search by email) → their transaction.
2. **Refund** the transaction (full).
3. Open the subscription → **Cancel** → **Immediately**. Refunding alone does not cancel the subscription.
4. The `subscription.canceled` webhook switches the account to Free within seconds. Check in Admin → Users.
5. Reply to the customer confirming the refund.

## "I paid but I'm still on Free"

1. Paddle → Developer tools → Notifications → your destination → **Logs**. Find the event for their subscription. Check the response code:
   - **401:** `PADDLE_WEBHOOK_SECRET` is wrong or missing in Vercel.
   - **500:** look at the Vercel function logs for `Paddle webhook:` lines (usually the DB, or the migration hasn't been run).
   - **200 with "User not identified":** checkout ran without `customData.userId`. Grant Pro manually (next step) and note the subscription ID.
2. Fix it right away: Admin panel → **Grant Pro** for that user. Then replay the event from Paddle's logs once the cause is fixed, so the subscription and customer IDs get stored and **Manage billing** works.

## Comp, gift or manual Pro

Admin panel → **Grant Pro** / **Revoke Pro**. These users have no Paddle customer, so **Manage billing** shows the fallback portal or an "email support" message.
