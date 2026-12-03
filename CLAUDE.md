# ThreeLanes — CLAUDE.md

## Project Overview

ThreeLanes is a SaaS Kanban board application with a fixed three-lane workflow (To Do → Doing → Done). It is a monetised product with Free and Pro tiers. Users can manage tasks, set categories, archive completed work, receive email/Slack notifications, and upgrade via Paddle.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router, Turbopack) + React 19 |
| Package manager | pnpm (CI uses pnpm 8, Node 20) |
| Language | TypeScript 5 |
| Styling | Tailwind CSS v4 + Shadcn UI (Radix UI) |
| Database | Neon — Lakebase Postgres 18 (project `crimson-rain-38026358`, branch `production`, aws eu-central-1) |
| Auth | Neon Auth (Managed Better Auth, `@neon/auth`): email/password + Google |
| Browser data access | Neon Data API (PostgREST, `@neon/postgrest-js`) + RLS on `auth.uid()` |
| Server data access | `@neondatabase/serverless` (`lib/db-server.ts`, owner role, bypasses RLS) |
| Payments | Paddle (subscription billing) |
| Drag & Drop | dnd-kit |
| Forms | React Hook Form + Zod |
| Notifications | Email summaries (Resend) + Slack OAuth |
| Analytics | Vercel Analytics + Speed Insights |
| Error Tracking | Seline |
| Testing | Vitest + React Testing Library |
| Deployment | Vercel |

---

## Commands

```bash
pnpm dev               # Start local dev server
pnpm build             # Production build
pnpm start             # Run production server locally
pnpm lint              # ESLint check
pnpm test              # Run Vitest tests
pnpm test:ui           # Vitest with browser UI
pnpm test:coverage     # Coverage report
pnpm security:check    # Run security audit script
```

> **Note:** TypeScript and ESLint errors **do** fail the build (`ignoreBuildErrors` and `ignoreDuringBuilds` have been removed from `next.config.mjs`). Run `npx tsc --noEmit` before pushing.

---

## Environment Variables

```env
# Neon (pull with: neon env pull --branch production — only Neon vars are touched)
DATABASE_URL=                       # Pooled; server routes only (owner role, bypasses RLS)
DATABASE_URL_UNPOOLED=              # Migrations / scripts
NEON_AUTH_BASE_URL=                 # Neon Auth endpoint, proxied at /api/auth
NEON_AUTH_JWKS_URL=
NEON_DATA_API_URL=                  # Exposed to the browser as NEXT_PUBLIC_NEON_DATA_API_URL by next.config.mjs
NEON_AUTH_COOKIE_SECRET=            # NOT created by Neon. 32+ random chars; signs session cookies. Required at build and runtime
# (also pulled, unused by the app: NEON_BRANCH, NEON_BRANCH_ID, NEON_FUNCTION_HOST_SUFFIX, AWS_* for the unused "uploads" bucket)

# Paddle
NEXT_PUBLIC_PADDLE_CLIENT_TOKEN=
NEXT_PUBLIC_PADDLE_PRICE_ID=
NEXT_PUBLIC_PADDLE_ENVIRONMENT=sandbox   # or production
PADDLE_WEBHOOK_SECRET=              # From Paddle dashboard → Notifications → Edit destination. REQUIRED in production — the webhook returns 401 without it
PADDLE_API_KEY=                     # Server-side only — used by /api/billing/portal to create customer-portal sessions
PADDLE_CUSTOMER_PORTAL_URL=         # Optional fallback portal link (https://customer-portal.paddle.com/cpl_...) when a session can't be created

# Email (Resend)
RESEND_API_KEY=                     # Required for sending email summaries
FROM_EMAIL=                         # Defaults to noreply@threelanes.app
CRON_SECRET=                        # Bearer token protecting cron routes (send-task-summary, slack/check-old-cards). Unset = always 401

# Slack OAuth
NEXT_PUBLIC_SLACK_CLIENT_ID=
SLACK_CLIENT_SECRET=
NEXT_PUBLIC_SLACK_REDIRECT_URI=

# App
NEXT_PUBLIC_APP_URL=
NEXT_PUBLIC_ADMIN_EMAIL=            # Optional single extra admin address — admin check is an explicit email allowlist (see lib/admin.ts), no domain matching
NODE_ENV=
```

The Supabase env vars were removed from Vercel and `.env.local` on 2026-12-02. The one-off `scripts/copy-supabase-to-neon.mjs` needs `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` set again to re-run.

Vercel: Production uses live Paddle values; Preview/Development keep the old sandbox `PADDLE_WEBHOOK_SECRET` and have no other Paddle vars. Local `.env.local` uses sandbox Paddle values (but a live `PADDLE_API_KEY`, so Manage billing won't work locally).

Local dev against a throwaway branch: `neon checkout dev --create --no-env-pull && neon env pull --branch dev --file .env.development.local -s postgres,auth,data-api`, then `neon checkout production --no-env-pull` so `.neon` points back at production. `next dev` loads `.env.development.local` over `.env.local`.

---

## Project Structure

```
app/
  admin/               # Protected admin panel (plan management)
  api/account/bootstrap/ # Called after sign-in: creates the profile or claims migrated Supabase data
  api/admin/           # Admin API: users list, grant-pro, revoke-pro (verified admin email required)
  api/auth/[...path]/  # Neon Auth proxy (auth.handler())
  api/export/          # GET ?format=csv (all tasks, or &boardId=) | json (whole account): signed-in user's own data, 10/min
  api/email/           # Email notification routes (settings, preview, reset-notification, send-task-summary)
  api/paddle/webhook/  # Paddle webhook handler (subscription events)
  api/slack/           # Slack OAuth routes (auth, callback, disconnect, check-old-cards)
  api/billing/portal/  # Creates an authenticated Paddle customer-portal link (Manage billing)
  auth/reset-password/ # Password reset with an emailed 6-digit code (email OTP)
  signin/ signup/      # Auth pages
  board/               # Protected main app page
  pricing/             # Public pricing page
  privacy|refund-policy|terms-and-conditions/
  layout.tsx           # Root layout (providers, analytics)
  page.tsx             # Public landing page

components/
  admin/               # pro-management.tsx — grant/revoke Pro UI
  ui/                  # Shadcn primitives (19+ components incl. table)
  auth/                # AuthForm, UserMenu, ClaimAccountBanner (verify email to restore migrated boards)
  boards/              # BoardSelector, BoardActions
  supabase-kanban-board.tsx  # Main board controller (state, queries, DnD)
  kanban-column.tsx / kanban-card.tsx
  add-task-dialog.tsx / edit-task-dialog.tsx
  archived-tasks-dialog.tsx
  paddle-provider.tsx   # The only Paddle integration: usePaddle() → plan, openCheckout, openPortal
  upgrade-modal.tsx     # Slim limit-hit modal (one line, price, Upgrade button)
  email-settings.tsx / slack-integration.tsx (Slack UI not currently rendered)
  usage-meter.tsx
  export-data-buttons.tsx  # Settings → Export: downloads from /api/export

contexts/
  auth-context.tsx     # Global auth state (useAuth hook) on the Neon Auth client; runs the account bootstrap

lib/
  auth/server.ts       # createNeonAuth: auth, getSessionUser(), getAdminUser()
  auth/client.ts       # authClient (browser), getCurrentUser(), getAccessToken() (Data API JWT from /api/auth/token)
  db.ts                # Browser Data API client: createClient() (supabase-js-shaped .from()/.rpc())
  db-types.ts          # Database type for the Data API client
  db-server.ts         # Server SQL: sql`...` tagged template (owner role — authorise in the route!)
  admin.ts             # isAdminEmail() — explicit email allowlist, single source of truth for the app-side admin check
  cap-enforcement.ts   # Plan limit checks (PLAN_LIMITS constants, no DB columns). Checks FAIL OPEN on DB errors
  plans.ts             # Plan copy (features, price label, limit messages) built from PLAN_LIMITS — use this, never hardcode
  paddle-webhook.ts    # Pure webhook helpers: signature verify, status→plan, ordering (unit-tested)
  rate-limit.ts        # In-memory rate limiting
  validation.ts        # Input sanitisation helpers
  email.ts / slack.ts  # Notification service logic
  logger.ts            # Dev-only console logger
  utils.ts             # cn() helper
  api/boards.ts        # Board CRUD helpers (cap checks enforced here)
  api/categories.ts    # Category CRUD helpers

neon/migrations/       # Authoritative schema: 0001_init (tables, RLS, grants, RPCs), 0002_account_bootstrap
scripts/               # neon-migrate.mjs (apply neon/migrations), copy-supabase-to-neon.mjs (one-off, done 2026-12-02)
supabase/migrations/   # Historical (Supabase era) — not applied to Neon
proxy.ts               # Neon Auth middleware: session refresh + redirects non-public pages to /signin
neon.ts                # Neon project config (auth, dataApi, uploads bucket, dev-branch TTL)
```

---

## Database Schema

| Table | Purpose |
|---|---|
| `profiles` | User metadata, Slack tokens, email notification settings |
| `boards` | User-owned boards |
| `columns` | Three columns per board (To Do, Doing, Done) with position |
| `tasks` | Individual tasks: title, description, category, position, archived |
| `categories` | User-defined label + hex colour pairs |
| `entitlements` | Per-user plan (`free`/`pro`), `paddle_customer_id`, `paddle_subscription_id`, `subscription_status`, `current_period_end`, `cancel_at_period_end`, `paddle_event_at`. Written ONLY by the Paddle webhook / admin routes (server SQL); users can only SELECT their own row. A missing row = Free. Limits live in `PLAN_LIMITS`, not here |
| `notifications_log` | Audit trail for sent notifications |

All tables use **Row-Level Security** for the Data API's `authenticated` role (`auth.uid()` = Neon Auth user id): users can only read/write their own rows. `profiles` is select + update of a few columns only; `notifications_log` has no browser access. User ids are Neon Auth uuids; there is deliberately no FK from `profiles` to `neon_auth.user` (see legacy claim below).

**DB Functions:**
- `bulk_update_task_positions(jsonb)` — batch position update for drag-drop (SECURITY INVOKER, so RLS applies)
- `increment_task_positions(uuid)` — shift all positions in a column (SECURITY INVOKER)
- `bootstrap_account(uuid)` — server-only (no Data API grant). Creates the profile, or claims a migrated profile with the same **verified** email (`ON UPDATE CASCADE` moves boards/categories/entitlements). Returns `verify_required` for an unverified match

---

## Authentication

- Neon Auth (Managed Better Auth): email/password + Google (shared Google credentials on Neon until your own are added)
- `proxy.ts` = `auth.middleware({ loginUrl: '/signin', publicRoutes })`; it also completes the OAuth verifier flow. Add new public pages / self-authenticating API routes to `publicRoutes`
- `AuthProvider` (`contexts/auth-context.tsx`) uses `authClient.useSession()`, then POSTs `/api/account/bootstrap` before exposing `user` (so the profile exists / is claimed before any query)
- `useAuth()` exposes: `user` (`{ id, email, name, image, emailVerified }`), `loading`, `accountStatus`, `signIn`, `signUp`, `signInWithGoogle`, `signOut`, `resetPassword` / `completePasswordReset` (email OTP), `sendVerificationCode` / `verifyEmail`
- Server routes: `getSessionUser()` / `getAdminUser()` from `lib/auth/server.ts`
- Browser Data API calls send a JWT from `/api/auth/token` (cached until ~1 min before its 15-min expiry). `authClient.token()` did not hit that endpoint in testing — don't switch back to it without checking
- Neon Auth settings (production branch): sign-up email verification OFF, shared SMTP (`auth@mail.myneon.app`). Codes work on shared SMTP; links don't — hence OTP for reset/verify
- **Migration from Supabase (2026-12-02):** password hashes could not move. Existing users sign in with Google (same email) or sign up again; their data is claimed by verified email. Email/password users must verify with a code (banner on /board)

---

## Billing (Paddle)

| | Free | Pro ($6/mo) |
|---|---|---|
| Boards | 1 | 100 |
| Active tasks/board | 50 | 1,000 |

Limits are hardcoded in `lib/cap-enforcement.ts` (`PLAN_LIMITS`) — not stored in the DB. Change them there only.

See `docs/BILLING_RUNBOOK.md` for the go-live checklist, refunds and "paid but still Free" triage.

- **Journey:** Free is the trial (no card, no time limit). Free users see an **Upgrade** button in the board header and user menu; hitting a limit opens the slim `UpgradeModal`. All of them call `usePaddle().openCheckout()`, which opens the Paddle overlay for the signed-in user (or sends signed-out visitors to `/signup?plan=pro` → `/board?checkout=pro` → checkout). Pro users get **Manage billing** in the user menu (Paddle portal: cancel, card, invoices). There is no in-app cancel flow
- `components/paddle-provider.tsx` is the only Paddle integration. It calls `Paddle.Environment.set('sandbox')` before `Initialize` when `NEXT_PUBLIC_PADDLE_ENVIRONMENT !== 'production'`, passes `customData.userId`, and on `checkout.completed` polls `entitlements` until the webhook flips the plan ("Activating Pro…" dialog)
- `app/api/paddle/webhook/route.ts` handles all `subscription.*` events the same way: plan = `pro` if status is `active`/`trialing`/`past_due`, else `free`. User found via `custom_data.userId`, falling back to `paddle_subscription_id`. Stores customer ID, status, period end, `cancel_at_period_end`, and `paddle_event_at` (older events are ignored; a different subscription can't downgrade a current Pro sub)
- Signature: `Paddle-Signature` HMAC with 5-min timestamp tolerance and multi-`h1` support (`lib/paddle-webhook.ts`). Unset `PADDLE_WEBHOOK_SECRET` → skipped outside production only; 401 in production
- `app/api/billing/portal/route.ts` creates a portal session via `POST /customers/{ctm}/portal-sessions` (`PADDLE_API_KEY`); falls back to `PADDLE_CUSTOMER_PORTAL_URL` or a 503 "email support"
- Refunds are manual: refund + cancel immediately in the Paddle dashboard; the webhook downgrades
- Cap checks enforced in both UI (`lib/cap-enforcement.ts`) and data layer (`lib/api/boards.ts`). Both are client-side only (no RLS cap policies) and fail open if the plan/count query errors
- The webhook writes `entitlements` with server SQL; `entitlements.user_id` references `profiles`, so a user must have signed in once (bootstrap) before their purchase can be recorded
- Downgrade deletes nothing; creation beyond Free limits is blocked

---

## Notifications

**Email:**
- Daily or weekly summaries of To Do tasks
- Opt-in per user; stores `notification_frequency` and `last_notification_sent` in `profiles`
- Sent via Resend (`lib/email.ts`)
- Routes: `GET/POST /api/email/settings`, `/api/email/send-task-summary` (GET for Vercel cron, POST for manual/test; both require `Bearer CRON_SECRET`)
- Cron schedule lives in `vercel.json`

**Slack:**
- OAuth flow: `/api/slack/auth` → `/api/slack/callback`
- Stores `slack_access_token`, `slack_user_id`, `slack_team_id`, `slack_channel_id` in `profiles`
- Sends DMs with formatted task blocks
- Disconnect: `POST /api/slack/disconnect` (clears tokens)
- Cron-style route `/api/slack/check-old-cards` (also `CRON_SECRET`-protected) is not scheduled in `vercel.json`

---

## Security

Security headers are set in `next.config.mjs` (`headers()`) for all routes:
- `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `X-XSS-Protection`, `Referrer-Policy: strict-origin-when-cross-origin`, HSTS
- CSP: allows `unsafe-inline`/`unsafe-eval` (required by Next.js + Seline); `connect-src`/`frame-src` include `https://*.neon.tech` (Data API, Neon Auth OAuth)
- CSP must list both `cdn.paddle.com` and `sandbox-cdn.paddle.com` (script/style) and `buy.paddle.com` / `sandbox-buy.paddle.com` (frame), or Paddle checkout breaks silently
- HTTPS redirect is left to Vercel

Admin access needs an allowlisted **and verified** email (`getAdminUser()`); Neon Auth lets anyone sign up with any address unverified.

Rate limiting (`lib/rate-limit.ts`): in-memory, per-user, per-operation:
- READ: 30/min, WRITE: 10/min, DELETE: 5/min

---

## State Management

- **React Context** — auth state only (`AuthProvider`)
- **Local component state** — all board/task/UI state lives in `SupabaseKanbanBoard`
- **localStorage** — persists `selectedBoardId` across page reloads
- **React Hook Form** — form state in dialogs
- No Redux, no Zustand, no realtime subscriptions (single-user design)

---

## Key Patterns

- **Smart container + dumb presenters**: `SupabaseKanbanBoard` owns state; `KanbanColumn`/`KanbanCard` are presentational
- **Browser queries via the Data API**: `createClient()` from `@/lib/db` (PostgREST, RLS-scoped). Server routes use `sql` from `@/lib/db-server` and must authorise themselves. No server actions
- **Nested board fetch**: boards → columns → tasks in a single Data API query
- **Soft deletion**: tasks are archived (`archived: true`), not deleted
- **Category sync**: categories are auto-created from task labels via `upsertCategory()`
- **`cn()` utility**: always use `cn()` from `@/lib/utils` for conditional Tailwind class merging

---

## Testing

```bash
pnpm test              # Run all tests
pnpm test:coverage     # With coverage report
```

- Config: `vitest.config.ts` (jsdom, v8 coverage)
- Tests live in `test/integration/` and next to source (`*.test.ts(x)` in `components/`, `contexts/`, `lib/`)
- CI: `.github/workflows/test.yml` runs tests + coverage on push/PR to `main`
- Setup file: `test/setup.ts`
- Path alias `@/` is mapped in vitest config

---

## Known Gotchas

0. **Neon branches** — `.neon` must point at `production` before `neon deploy`. Test users belong on a `dev` branch (7-day TTL from `neon.ts`), not production auth.
1. **Single Paddle provider** — `components/paddle-provider.tsx` is the only Paddle.js wrapper (uses `(window as any).Paddle`). Don't add a second one; extend `usePaddle()` instead.
2. **`@dnd-kit` uses `"latest"`** — pin these if the app breaks unexpectedly after a fresh install.
3. **Cap enforcement is partially client-side** — checks run in `lib/cap-enforcement.ts` (UI) and `lib/api/boards.ts` (data layer for create operations), but other mutations (e.g. unarchiving tasks) are not server-guarded.
4. **Debug/test/legacy routes removed** — `/api/debug`, `/api/debug-boards`, `/api/test`, `/api/auth/init`, the legacy `/api/billing/webhook` and `/api/subscription/cancel` are gone. The only billing webhook is `/api/paddle/webhook`.
5. **`getUserUsageStats` has an N+1 pattern** — fetches all board IDs then all tasks in two sequential queries. Acceptable at current scale.
6. **No realtime** — board data is fetched on load only; no live collaboration.
7. **Admin check is an explicit email allowlist** — `lib/admin.ts` matches `ADMIN_ADDRESSES` plus optional `NEXT_PUBLIC_ADMIN_EMAIL`; domain matching was removed. Server routes also require `emailVerified`. Update `ADMIN_ADDRESSES` if admins change.
8. **Supabase leftovers** — `supabase/migrations/` and the `SUPABASE_*` env vars are historical. The Supabase project (`ohmvgoowdrsjebnvanih`) still holds the pre-migration data; decommission it once all users have signed in to Neon. Unused Supabase tables (`admin_audit_log`, `export_tokens`, `subscription_events`) were not migrated.
9. **Docs** — the only docs are this file, `README.md`, `docs/BILLING_RUNBOOK.md`, `docs/INTEGRATIONS.md` (Resend + Slack setup) and `test/README.md`. ~65 historical root `*.md` progress/fix notes were deleted on 2026-12-02 (still in git history before that date); don't recreate per-task progress files. The only agent skill copy kept is `.claude/skills/supabase-postgres-best-practices` (generic Postgres advice).
10. **`vercel.json` cron points at a missing route** — `/api/cron/prune-archives` does not exist (404 nightly). Remove it or implement it.

---

## TODO

Outstanding work items, roughly in priority order:

### 🔴 Must do before scaling production traffic

- [x] **Move to Neon** — done 2026-12-02 (schema + RLS, data copied, Neon Auth, Data API, server SQL). `entitlements` is read-only for users
- [x] **Deploy the Neon build** — done 2026-12-02: Neon vars set in Vercel Production + Preview (Preview uses the production DB/auth); Neon Auth trusts `https://www.threelanes.app` and `https://threelanes.app` (not `*.vercel.app` previews)
- [ ] **Neon Auth production setup** — custom SMTP (shared sender is for getting started), own Google OAuth credentials (redirect `{NEON_AUTH_BASE_URL}/callback/google`); consider turning on sign-up email verification
- [ ] **Tell existing users** — passwords didn't migrate: sign in with Google or sign up again with the same email (then verify by code) to get their boards back
- [x] **Update pricing/terms/refund pages** — done; Free = 1 board / 50 tasks, Pro = 100 boards / 1,000 tasks
- [x] **Forgot password flow** — done; emailed 6-digit code (Neon Auth email OTP) on `/auth/reset-password`
- [x] **Delete debug routes** — done in the working tree (`/api/debug`, `/api/debug-boards`, `/api/test`, `/api/auth/init`, legacy `/api/billing/webhook`); commit and deploy the deletions
- [x] **Paddle live config + Vercel env vars** — done 2026-12-02: live product `pro_01m8vp0ahzabqqytf7hq6ej0vk`, price `pri_01m8vp0amrkrckjhxabyzbn2rw` ($6/mo), client token, webhook destination `ntfset_01m8vp0pfjwmpswzzgpbt1fxyw` → `https://www.threelanes.app/api/paddle/webhook` (signature verified with a Paddle simulation), default payment link `/pricing`, API key; all set in Vercel Production. Check Paddle → Notifications for older destinations and deactivate them
- [ ] **Fix `vercel.json` cron** — remove or implement `/api/cron/prune-archives`

### 🟠 Important / correctness

- [ ] **End-to-end payment flow test** — sandbox: buy → "You're on Pro" → Manage billing → cancel → Free; then one live purchase + refund (runbook)
- [ ] **Server-side cap guards on unarchive** — currently unarchiving a task bypasses the active task cap; add a server check or at minimum a client-side check before the Data API update call
- [ ] **Enforce caps in the DB (RLS)** — all cap checks are client-side and fail open; a free user calling the Data API directly can exceed limits

### 🟡 Code quality / tech debt

- [x] **Clean up stale root docs** — done 2026-12-02: historical root `.md` files, old feature notes in `docs/`, duplicate skill copies (`.agents/`, `.augment/`, `.windsurf/`) and the `objective-kepler` worktree removed; `README.md` rewritten; Slack/Resend setup consolidated into `docs/INTEGRATIONS.md`
- [ ] **Pin `@dnd-kit` versions** — all dnd-kit packages currently use `"latest"`, which can cause silent breakage after a fresh install; pin to the currently installed versions

### 🟢 Nice to have

- [ ] **Write tests for monetisation layer** — `lib/paddle-webhook.ts` is covered; `lib/cap-enforcement.ts`, the webhook route's DB path and the admin API routes are not
- [ ] **Fix N+1 in `getUserUsageStats`** — replace the two sequential queries (fetch board IDs, then fetch tasks per board) with a single aggregating SQL query or RPC call
- [ ] **Show cancellation state** — when `cancel_at_period_end` is true, show "Pro until <current_period_end>" in the header/user menu
- [ ] **Read-only over-limit boards after downgrade** — today a user can pay one month, create many boards, cancel and keep editing them all
- [ ] **Annual plan / reverse-trial experiment / paywall analytics** — phase 2 conversion work
- [ ] **Pro users at Pro limits see the Upgrade modal** — `UpgradeModal` is shown on any cap hit; show a plain "limit reached" message for Pro
