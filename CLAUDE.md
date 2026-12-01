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
PADDLE_API_KEY=                     # Server-side only — used by /api/subscription/cancel (if unset, that route downgrades locally WITHOUT cancelling in Paddle)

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
  api/subscription/cancel/  # Cancel-Pro endpoint (currently not called from the UI)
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
  paddle-provider.tsx / upgrade-modal.tsx
  email-settings.tsx / slack-integration.tsx
  usage-meter.tsx / cap-warning.tsx
  resolve-overlimit-wizard.tsx
  cancel-subscription-dialog.tsx  # Links to Paddle customer portal
  cancellation-banner.tsx         # Stub (no-op) — complex flow removed
  export-data-buttons.tsx

contexts/
  auth-context.tsx     # Global auth state (useAuth hook)
  paddle-context.tsx   # Newer Paddle integration (used by pro-intent-modal)

lib/
  supabase.ts          # Full DB type definitions (Database type)
  supabase-server.ts   # Server-side Supabase client
  admin.ts             # isAdminEmail() — explicit email allowlist, single source of truth for the app-side admin check
  cap-enforcement.ts   # Plan limit checks (PLAN_LIMITS constants, no DB columns). Checks FAIL OPEN on DB errors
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
| `entitlements` | Per-user plan (`free`/`pro`), `paddle_subscription_id`, `subscription_status`, `plan_intent`, `first_login_completed`. Written by the Paddle webhook / admin routes via service role; users can only read their own row. Actual limits live in `PLAN_LIMITS`, not here |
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

- Two Paddle context files exist (`components/paddle-provider.tsx` used by layout/pricing/upgrade-modal; `contexts/paddle-context.tsx` used by pro-intent-modal) — **TODO: consolidate into one**
- `usePaddle().openCheckout(email, userId)` triggers the overlay; `userId` is passed as Paddle `customData` so the webhook can identify the user
- `app/api/paddle/webhook/route.ts` handles `subscription.activated` / `subscription.updated` (→ plan `pro`, upsert by `custom_data.userId`) and `subscription.canceled` (→ plan `free`, matched by `paddle_subscription_id`). `past_due` / `paused` are not handled
- Webhook signature verified via `PADDLE_WEBHOOK_SECRET` (set in Paddle dashboard → Notifications → Edit destination). If the secret is unset, verification is skipped outside production only; in production the webhook returns 401
- `app/api/subscription/cancel/route.ts` can cancel via the Paddle API (`PADDLE_API_KEY`), but no UI calls it yet; `cancel-subscription-dialog.tsx` links to the Paddle customer portal instead
- Cap checks enforced in both UI (`lib/cap-enforcement.ts`) and data layer (`lib/api/boards.ts`). Both are client-side only (no RLS cap policies) and fail open if the plan/count query errors
- `ResolveOverlimitWizard` guides users through deleting extra boards / archiving excess tasks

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

1. **Two Paddle providers** — `components/paddle-provider.tsx` and `contexts/paddle-context.tsx` both wrap Paddle.js with slightly different APIs. The global `window.Paddle` type lives in `paddle-context.tsx`; `paddle-provider.tsx` uses `(window as any).Paddle` to avoid merging conflicts. These should be consolidated.
2. **`@dnd-kit` uses `"latest"`** — pin these if the app breaks unexpectedly after a fresh install.
3. **Cap enforcement is partially client-side** — checks run in `lib/cap-enforcement.ts` (UI) and `lib/api/boards.ts` (data layer for create operations), but other mutations (e.g. unarchiving tasks) are not server-guarded.
4. **Debug/test/legacy routes removed** — `/api/debug`, `/api/debug-boards`, `/api/test`, `/api/auth/init` and the legacy `/api/billing/webhook` have been deleted (uncommitted at time of writing). The only billing webhook is `/api/paddle/webhook`.
5. **`getUserUsageStats` has an N+1 pattern** — fetches all board IDs then all tasks in two sequential queries. Acceptable at current scale.
6. **No Supabase real-time** — board data is fetched on load only; no live collaboration.
7. **Admin check is an explicit email allowlist** — `lib/admin.ts` matches `ADMIN_ADDRESSES` plus optional `NEXT_PUBLIC_ADMIN_EMAIL`; domain matching was removed. Update `ADMIN_ADDRESSES` if admins change. **However**, the DB function `is_admin()` in `supabase/migrations/admin_entitlements_policies.sql` still matches the `@threelanes.app` / `@teamtwobees.com` domains — keep it in sync (or tighten it) when applying that migration.
8. **Entitlements schema drift** — `add_entitlements_table.sql` creates only `user_id, plan, paddle_subscription_id, updated_at`. Later migrations add `subscription_status`, `plan_intent`, etc. `create_entitlements_trigger.sql` (auto-create on signup) and `/api/subscription/cancel` still reference legacy columns (`board_cap`, `active_cap_per_board`, `archived_cap_per_user`) that the simplified table does not define. A failing trigger on `auth.users` would block signups — verify the live schema before relying on it.
9. **Stale docs** — most root-level `*.md` files (PHASE_*, *_FIX*, PADDLE_*, APP_GATING, SIGNUP_AND_UPGRADE_FLOW, SETUP, README, SECURITY) are historical and disagree with the code (e.g. Free = 100 tasks, `/app`, `plan_status`). Treat this file and the source as authoritative.
10. **`vercel.json` cron points at a missing route** — `/api/cron/prune-archives` does not exist (404 nightly). Remove it or implement it.

---

## TODO

Outstanding work items, roughly in priority order:

### 🔴 Must do before scaling production traffic

- [ ] **Apply DB migrations** — run `supabase/migrations/add_entitlements_table.sql` and `supabase/migrations/admin_entitlements_policies.sql` against the live Supabase project (via Supabase dashboard → SQL editor or `supabase db push`). First reconcile the schema drift in Known Gotcha 8 and the domain-based `is_admin()` in gotcha 7
- [x] **Update pricing/terms/refund pages** — done; Free = 1 board / 50 tasks, Pro = 100 boards / 1,000 tasks
- [x] **Forgot password flow** — done; uses `resetPasswordForEmail` → `/auth/reset-password` (URL must be in Supabase allowed redirect list)
- [x] **Delete debug routes** — done in the working tree (`/api/debug`, `/api/debug-boards`, `/api/test`, `/api/auth/init`, legacy `/api/billing/webhook`); commit and deploy the deletions
- [ ] **Add missing Vercel env vars** — `SUPABASE_SERVICE_ROLE_KEY`, `PADDLE_WEBHOOK_SECRET` (mandatory — webhook rejects all requests in production without it), `PADDLE_API_KEY`, `RESEND_API_KEY`, `CRON_SECRET`, and optionally `NEXT_PUBLIC_ADMIN_EMAIL` must be set in Vercel project settings
- [ ] **Fix `vercel.json` cron** — remove or implement `/api/cron/prune-archives`
- [ ] **Configure Paddle webhook URL** — in Paddle dashboard → Notifications → Edit destination, set the endpoint to `https://yourdomain.com/api/paddle/webhook` so subscription events are delivered

### 🟠 Important / correctness

- [ ] **End-to-end payment flow test** — verify the full Paddle sandbox checkout → webhook → entitlement upsert → board unlocks pipeline works with real sandbox credentials
- [ ] **Server-side cap guards on unarchive** — currently unarchiving a task bypasses the active task cap; add a server check or at minimum a client-side check before the Supabase update call
- [ ] **Enforce caps in the DB (RLS)** — all cap checks are client-side and fail open; a free user calling Supabase directly can exceed limits
- [ ] **Fix `/api/subscription/cancel`** — hardcodes `active_cap_per_board: 10`, writes legacy columns without checking errors, and downgrades locally (no Paddle cancel) when `PADDLE_API_KEY` is missing
- [ ] **Handle more Paddle events** — `subscription.past_due` / `paused`; `subscription.updated` currently always sets Pro

### 🟡 Code quality / tech debt

- [ ] **Migrate from `@supabase/auth-helpers-nextjs` to `@supabase/ssr`** — `auth-helpers-nextjs` is deprecated; the replacement is `@supabase/ssr` which provides the same cookie-based session management with better Next.js 15 compatibility. Requires updating `lib/supabase.ts`, `lib/supabase-server.ts`, `contexts/auth-context.tsx`, and all route handlers
- [ ] **Consolidate two Paddle providers** — `components/paddle-provider.tsx` (used by layout, upgrade-modal, pricing) and `contexts/paddle-context.tsx` (used by pro-intent-modal) duplicate Paddle initialisation logic. Merge into a single provider with a unified `usePaddle()` hook
- [ ] **Clean up stale root docs** — ~65 historical `.md` files at the repo root (all `ADMIN_*`, `PHASE_*`, `*_FIX*`, `FINAL_*`, `TESTING_*`, `PADDLE_*` progress/resume files, etc.) are stale and contradict the code; delete or move to an `archive/` folder. Also remove the stray `app/board/page.tsx.clean` and the nested `.claude/worktrees/objective-kepler` copy, and rewrite `README.md` (still v0 boilerplate)
- [ ] **Pin `@dnd-kit` versions** — all dnd-kit packages currently use `"latest"`, which can cause silent breakage after a fresh install; pin to the currently installed versions

### 🟢 Nice to have

- [ ] **Write tests for monetisation layer** — no tests currently cover `lib/cap-enforcement.ts`, `app/api/paddle/webhook/route.ts`, or the admin API routes (`grant-pro`, `revoke-pro`, `users`)
- [ ] **Fix N+1 in `getUserUsageStats`** — replace the two sequential queries (fetch board IDs, then fetch tasks per board) with a single aggregating SQL query or Supabase RPC call
- [ ] **Cancellation flow** — `components/cancellation-banner.tsx` is a no-op stub; `cancel-subscription-dialog.tsx` links to the generic Paddle customer portal. A proper cancellation flow (Paddle cancel API call → webhook updates entitlement → banner shows end date) would improve UX
