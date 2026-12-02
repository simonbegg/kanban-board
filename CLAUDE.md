# ThreeLanes — CLAUDE.md

## Project Overview

ThreeLanes is a SaaS Kanban board application with a fixed three-lane workflow (To Do → Doing → Done). It is a monetised product with Free and Pro tiers. Users can manage tasks, set categories, archive completed work, receive email/Slack notifications, and upgrade via Paddle.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 15.2.8 (App Router) + React 19 |
| Package manager | pnpm (CI uses pnpm 8, Node 20) |
| Language | TypeScript 5 |
| Styling | Tailwind CSS v4 + Shadcn UI (Radix UI) |
| Database / Auth | Supabase (PostgreSQL + RLS + Auth) |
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
# Supabase
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=          # Server-side only — used by admin routes and Paddle webhook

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
CRON_SECRET=                        # Bearer token protecting cron routes (send-task-summary, slack/check-old-cards)

# Slack OAuth
NEXT_PUBLIC_SLACK_CLIENT_ID=
SLACK_CLIENT_SECRET=
NEXT_PUBLIC_SLACK_REDIRECT_URI=

# App
NEXT_PUBLIC_APP_URL=
NEXT_PUBLIC_ADMIN_EMAIL=            # Optional single extra admin address — admin check is an explicit email allowlist (see lib/admin.ts), no domain matching
NODE_ENV=
```

---

## Project Structure

```
app/
  admin/               # Protected admin panel (plan management)
  api/admin/           # Admin API: users list, grant-pro, revoke-pro
  api/email/           # Email notification routes (settings, preview, reset-notification, send-task-summary)
  api/paddle/webhook/  # Paddle webhook handler (subscription events)
  api/slack/           # Slack OAuth routes (auth, callback, disconnect, check-old-cards)
  api/billing/portal/  # Creates an authenticated Paddle customer-portal link (Manage billing)
  auth/callback/       # Supabase OAuth redirect handler
  auth/reset-password/ # Password reset page (token-hash verification)
  signin/ signup/      # Auth pages
  board/               # Protected main app page
  pricing/             # Public pricing page
  privacy|refund-policy|terms-and-conditions/
  layout.tsx           # Root layout (providers, analytics)
  page.tsx             # Public landing page

components/
  admin/               # pro-management.tsx — grant/revoke Pro UI
  ui/                  # Shadcn primitives (19+ components incl. table)
  auth/                # AuthForm, UserMenu (admin link visible to admin emails)
  boards/              # BoardSelector, BoardActions
  supabase-kanban-board.tsx  # Main board controller (state, queries, DnD)
  kanban-column.tsx / kanban-card.tsx
  add-task-dialog.tsx / edit-task-dialog.tsx
  archived-tasks-dialog.tsx
  paddle-provider.tsx   # The only Paddle integration: usePaddle() → plan, openCheckout, openPortal
  upgrade-modal.tsx     # Slim limit-hit modal (one line, price, Upgrade button)
  email-settings.tsx / slack-integration.tsx (Slack UI not currently rendered)
  usage-meter.tsx
  export-data-buttons.tsx

contexts/
  auth-context.tsx     # Global auth state (useAuth hook)

lib/
  supabase.ts          # Full DB type definitions (Database type)
  supabase-server.ts   # Server-side Supabase client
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

supabase/migrations/   # Raw SQL migration files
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
| `entitlements` | Per-user plan (`free`/`pro`), `paddle_customer_id`, `paddle_subscription_id`, `subscription_status`, `current_period_end`, `cancel_at_period_end`, `paddle_event_at` (+ unused legacy columns in the live DB: `board_cap`, `status`, `enforcement_state`, …). Written ONLY by the Paddle webhook / admin routes via service role; users can only SELECT their own row (`20261202_billing_launch.sql`). A missing row = Free. Limits live in `PLAN_LIMITS`, not here |
| `notifications_log` | Audit trail for sent notifications |

All tables use **Row-Level Security** — users can only read/write their own rows.

**DB Functions:**
- `bulk_update_task_positions(jsonb)` — batch position update for drag-drop
- `increment_task_positions(uuid)` — shift all positions in a column

---

## Authentication

- Supabase Auth: email/password + Google OAuth
- Sessions stored in cookies (httpOnly, secure)
- `AuthProvider` (`contexts/auth-context.tsx`) wraps the entire app
- `useAuth()` exposes: `user`, `loading`, `signIn`, `signUp`, `signInWithGoogle`, `signOut`
- `/auth/callback` exchanges OAuth code for session, then redirects to `/board`
- `/board` redirects to `/` if user is not authenticated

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

Middleware (`middleware.ts`) applies to all routes except static assets:
- HTTPS redirect in production
- `X-Frame-Options: DENY` — clickjacking protection
- `X-Content-Type-Options: nosniff`
- `X-XSS-Protection: 1; mode=block`
- `Referrer-Policy: strict-origin-when-cross-origin`
- CSP: allows `unsafe-inline`/`unsafe-eval` (required by Next.js + Seline)
- CSP must list both `cdn.paddle.com` and `sandbox-cdn.paddle.com` (script/style) and `buy.paddle.com` / `sandbox-buy.paddle.com` (frame), or Paddle checkout breaks silently

Rate limiting (`lib/rate-limit.ts`): in-memory, per-user, per-operation:
- READ: 30/min, WRITE: 10/min, DELETE: 5/min

---

## State Management

- **React Context** — auth state only (`AuthProvider`)
- **Local component state** — all board/task/UI state lives in `SupabaseKanbanBoard`
- **localStorage** — persists `selectedBoardId` across page reloads
- **React Hook Form** — form state in dialogs
- No Redux, no Zustand, no real-time Supabase subscriptions (single-user design)

---

## Key Patterns

- **Smart container + dumb presenters**: `SupabaseKanbanBoard` owns state; `KanbanColumn`/`KanbanCard` are presentational
- **Client-side Supabase queries**: all DB access uses `createClientComponentClient()` — no server actions
- **Nested board fetch**: boards → columns → tasks in a single Supabase query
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

1. **Single Paddle provider** — `components/paddle-provider.tsx` is the only Paddle.js wrapper (uses `(window as any).Paddle`). Don't add a second one; extend `usePaddle()` instead.
2. **`@dnd-kit` uses `"latest"`** — pin these if the app breaks unexpectedly after a fresh install.
3. **Cap enforcement is partially client-side** — checks run in `lib/cap-enforcement.ts` (UI) and `lib/api/boards.ts` (data layer for create operations), but other mutations (e.g. unarchiving tasks) are not server-guarded.
4. **Debug/test/legacy routes removed** — `/api/debug`, `/api/debug-boards`, `/api/test`, `/api/auth/init`, the legacy `/api/billing/webhook` and `/api/subscription/cancel` are gone. The only billing webhook is `/api/paddle/webhook`.
5. **`getUserUsageStats` has an N+1 pattern** — fetches all board IDs then all tasks in two sequential queries. Acceptable at current scale.
6. **No Supabase real-time** — board data is fetched on load only; no live collaboration.
7. **Admin check is an explicit email allowlist** — `lib/admin.ts` matches `ADMIN_ADDRESSES` plus optional `NEXT_PUBLIC_ADMIN_EMAIL`; domain matching was removed. Update `ADMIN_ADDRESSES` if admins change. Admin routes use the service role; `20261202_billing_launch.sql` drops the domain-matching admin RLS policies on `entitlements` (other tables were not audited).
8. **Entitlements schema drift** — the live `entitlements` table has many legacy columns (`board_cap`, `active_cap_per_board`, `status`, `enforcement_state`, `primary_board_id`, …) that the code ignores; the older migration files in the repo don't match it. There is no entitlements trigger on `auth.users` in production (only `handle_new_user` → `profiles`) — don't apply `create_entitlements_trigger.sql`. The authoritative billing migration is `20261202_billing_launch.sql`.
9. **Stale docs** — most root-level `*.md` files (PHASE_*, *_FIX*, PADDLE_*, APP_GATING, SIGNUP_AND_UPGRADE_FLOW, SETUP, README, SECURITY) are historical and disagree with the code (e.g. Free = 100 tasks, `/app`, `plan_status`). Treat this file and the source as authoritative.
10. **`vercel.json` cron points at a missing route** — `/api/cron/prune-archives` does not exist (404 nightly). Remove it or implement it.

---

## TODO

Outstanding work items, roughly in priority order:

### 🔴 Must do before scaling production traffic

- [ ] **Apply `supabase/migrations/20261202_billing_launch.sql`** — CRITICAL: the live DB lets any signed-in user UPDATE/INSERT their own `entitlements` row (self-grant Pro). This migration makes the table read-only for clients and adds the webhook columns. Don't apply the older `add_entitlements_table.sql` / `admin_entitlements_policies.sql` / `create_entitlements_trigger.sql`
- [x] **Update pricing/terms/refund pages** — done; Free = 1 board / 50 tasks, Pro = 100 boards / 1,000 tasks
- [x] **Forgot password flow** — done; uses `resetPasswordForEmail` → `/auth/reset-password` (URL must be in Supabase allowed redirect list)
- [x] **Delete debug routes** — done in the working tree (`/api/debug`, `/api/debug-boards`, `/api/test`, `/api/auth/init`, legacy `/api/billing/webhook`); commit and deploy the deletions
- [ ] **Paddle live config + Vercel env vars** — follow the go-live checklist in `docs/BILLING_RUNBOOK.md` (live client token, price ID, API key, webhook destination + secret, default payment link, `NEXT_PUBLIC_PADDLE_ENVIRONMENT=production`), plus `RESEND_API_KEY`, `CRON_SECRET`
- [ ] **Fix `vercel.json` cron** — remove or implement `/api/cron/prune-archives`

### 🟠 Important / correctness

- [ ] **End-to-end payment flow test** — sandbox: buy → "You're on Pro" → Manage billing → cancel → Free; then one live purchase + refund (runbook)
- [ ] **Server-side cap guards on unarchive** — currently unarchiving a task bypasses the active task cap; add a server check or at minimum a client-side check before the Supabase update call
- [ ] **Enforce caps in the DB (RLS)** — all cap checks are client-side and fail open; a free user calling Supabase directly can exceed limits

### 🟡 Code quality / tech debt

- [ ] **Migrate from `@supabase/auth-helpers-nextjs` to `@supabase/ssr`** — `auth-helpers-nextjs` is deprecated; the replacement is `@supabase/ssr` which provides the same cookie-based session management with better Next.js 15 compatibility. Requires updating `lib/supabase.ts`, `lib/supabase-server.ts`, `contexts/auth-context.tsx`, and all route handlers
- [ ] **Clean up stale root docs** — ~65 historical `.md` files at the repo root (all `ADMIN_*`, `PHASE_*`, `*_FIX*`, `FINAL_*`, `TESTING_*`, `PADDLE_*` progress/resume files, etc.) are stale and contradict the code; delete or move to an `archive/` folder. Also remove the nested `.claude/worktrees/objective-kepler` copy, and rewrite `README.md` (still v0 boilerplate)
- [ ] **Pin `@dnd-kit` versions** — all dnd-kit packages currently use `"latest"`, which can cause silent breakage after a fresh install; pin to the currently installed versions

### 🟢 Nice to have

- [ ] **Write tests for monetisation layer** — `lib/paddle-webhook.ts` is covered; `lib/cap-enforcement.ts`, the webhook route's DB path and the admin API routes are not
- [ ] **Fix N+1 in `getUserUsageStats`** — replace the two sequential queries (fetch board IDs, then fetch tasks per board) with a single aggregating SQL query or Supabase RPC call
- [ ] **Show cancellation state** — when `cancel_at_period_end` is true, show "Pro until <current_period_end>" in the header/user menu
- [ ] **Read-only over-limit boards after downgrade** — today a user can pay one month, create many boards, cancel and keep editing them all
- [ ] **Annual plan / reverse-trial experiment / paywall analytics** — phase 2 conversion work
- [ ] **Pro users at Pro limits see the Upgrade modal** — `UpgradeModal` is shown on any cap hit; show a plain "limit reached" message for Pro
