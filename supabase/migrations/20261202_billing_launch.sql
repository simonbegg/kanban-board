-- ===========================================================================
-- Billing launch: lock down entitlements + columns the Paddle webhook needs.
-- Idempotent — safe to run more than once. Run in Supabase SQL editor.
--
-- WHY: the live DB had "Users can update/insert their own entitlements"
-- policies with no column restriction, so any signed-in user could set
-- plan = 'pro' from the browser. Entitlements must only be written by the
-- service role (Paddle webhook, admin API routes), which bypasses RLS.
-- ===========================================================================

-- 1. Columns used by app/api/paddle/webhook/route.ts ------------------------
alter table public.entitlements add column if not exists paddle_customer_id     text;
alter table public.entitlements add column if not exists paddle_subscription_id text;
alter table public.entitlements add column if not exists subscription_status    text default 'none';
alter table public.entitlements add column if not exists current_period_end     timestamptz;
alter table public.entitlements add column if not exists cancel_at_period_end   boolean default false;
alter table public.entitlements add column if not exists paddle_event_at        timestamptz;
alter table public.entitlements add column if not exists updated_at             timestamptz not null default now();

create index if not exists idx_entitlements_paddle_subscription_id on public.entitlements(paddle_subscription_id);
create index if not exists idx_entitlements_paddle_customer_id     on public.entitlements(paddle_customer_id);

-- 2. RLS: users may READ their own row, nothing else ------------------------
alter table public.entitlements enable row level security;

drop policy if exists "Users can insert their own entitlements"   on public.entitlements;
drop policy if exists "Users can update their own entitlements"   on public.entitlements;
drop policy if exists "Users can view their own entitlements"     on public.entitlements;
drop policy if exists "Users can view own entitlements"           on public.entitlements;
drop policy if exists "Users can read own entitlement"            on public.entitlements;
drop policy if exists "Admins can view any entitlements"          on public.entitlements;
drop policy if exists "Admins can insert any entitlements"        on public.entitlements;
drop policy if exists "Admins can update any entitlements"        on public.entitlements;
drop policy if exists "Admins can delete any entitlements"        on public.entitlements;
drop policy if exists "Service role can manage all entitlements"  on public.entitlements;
drop policy if exists "Service role has full access"              on public.entitlements;

create policy "Users can read own entitlement"
  on public.entitlements for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- Belt and braces: even if a permissive policy is added later, the client
-- roles have no write privilege on this table.
revoke insert, update, delete on public.entitlements from anon, authenticated;
grant select on public.entitlements to authenticated;

-- 3. Domain-matching admin helper is no longer used by any policy ------------
drop function if exists public.is_admin();
