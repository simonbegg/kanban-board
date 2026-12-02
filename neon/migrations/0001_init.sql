-- ===========================================================================
-- ThreeLanes schema on Neon (Lakebase Postgres + Neon Auth + Data API)
--
-- Browser code reaches these tables through the Data API as the
-- `authenticated` role, authorised by RLS on auth.uid() (the Neon Auth JWT
-- `sub`). Server code (route handlers) connects with DATABASE_URL as the
-- owner and bypasses RLS — it must do its own authorisation.
--
-- User ids are Neon Auth user ids (uuid). There is deliberately no FK from
-- profiles.id to neon_auth."user"(id): migrated Supabase rows keep their old
-- ids until the owner signs in and claims them (see bootstrap_account in
-- 0002_account_bootstrap.sql).
-- ===========================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- tables ---
create table if not exists public.profiles (
  id                          uuid primary key,
  email                       text not null,
  full_name                   text,
  avatar_url                  text,
  created_at                  timestamptz default now(),
  updated_at                  timestamptz default now(),
  slack_access_token          text,
  slack_user_id               text,
  slack_team_id               text,
  slack_channel_id            text,
  slack_connected_at          timestamptz,
  email_notifications_enabled boolean default false,
  notification_email          text,
  notification_frequency      text default 'daily' check (notification_frequency in ('daily','weekly')),
  last_notification_sent      timestamptz
);

create table if not exists public.boards (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  description text,
  user_id     uuid not null default auth.uid() references public.profiles(id) on delete cascade on update cascade,
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);

create table if not exists public.columns (
  id         uuid primary key default gen_random_uuid(),
  title      text not null,
  board_id   uuid not null references public.boards(id) on delete cascade,
  position   integer not null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.tasks (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  description text,
  category    text not null,
  column_id   uuid not null references public.columns(id) on delete cascade,
  board_id    uuid not null references public.boards(id) on delete cascade,
  position    integer not null,
  created_at  timestamptz default now(),
  updated_at  timestamptz default now(),
  archived    boolean not null default false,
  archived_at timestamptz
);

create table if not exists public.categories (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  color      text not null,
  user_id    uuid not null default auth.uid() references public.profiles(id) on delete cascade on update cascade,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (user_id, name)
);

create table if not exists public.entitlements (
  user_id                uuid primary key references public.profiles(id) on delete cascade on update cascade,
  plan                   text not null default 'free' check (plan in ('free','pro')),
  paddle_customer_id     text,
  paddle_subscription_id text,
  subscription_status    text default 'none',
  current_period_end     timestamptz,
  cancel_at_period_end   boolean default false,
  paddle_event_at        timestamptz,
  created_at             timestamptz default now(),
  updated_at             timestamptz not null default now()
);

create table if not exists public.notifications_log (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references public.profiles(id) on delete cascade on update cascade,
  task_id           uuid not null references public.tasks(id) on delete cascade,
  notification_type text not null,
  sent_at           timestamptz default now(),
  metadata          jsonb
);

-- --------------------------------------------------------------- indexes ---
create index if not exists idx_boards_user_id            on public.boards(user_id);
create index if not exists idx_columns_board_id          on public.columns(board_id);
create index if not exists idx_tasks_board_id            on public.tasks(board_id);
create index if not exists idx_tasks_column_id           on public.tasks(column_id);
create index if not exists idx_tasks_board_archived      on public.tasks(board_id, archived);
create index if not exists idx_tasks_archived_at         on public.tasks(archived_at) where archived;
create index if not exists idx_categories_user_id        on public.categories(user_id);
create index if not exists idx_entitlements_paddle_sub   on public.entitlements(paddle_subscription_id);
create index if not exists idx_entitlements_paddle_cust  on public.entitlements(paddle_customer_id);
create index if not exists idx_notifications_log_user_id on public.notifications_log(user_id);
create index if not exists idx_notifications_log_task_id on public.notifications_log(task_id);
create index if not exists idx_profiles_email_lower      on public.profiles(lower(email));
create index if not exists idx_profiles_email_notifications on public.profiles(email_notifications_enabled) where email_notifications_enabled;

-- ------------------------------------------------------------------- RLS ---
alter table public.profiles          enable row level security;
alter table public.boards            enable row level security;
alter table public.columns           enable row level security;
alter table public.tasks             enable row level security;
alter table public.categories        enable row level security;
alter table public.entitlements      enable row level security;
alter table public.notifications_log enable row level security;

drop policy if exists profiles_select_own on public.profiles;
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_select_own on public.profiles for select to authenticated using (id = auth.uid());
create policy profiles_update_own on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists boards_own on public.boards;
create policy boards_own on public.boards for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists columns_own on public.columns;
create policy columns_own on public.columns for all to authenticated
  using (exists (select 1 from public.boards b where b.id = columns.board_id and b.user_id = auth.uid()))
  with check (exists (select 1 from public.boards b where b.id = columns.board_id and b.user_id = auth.uid()));

drop policy if exists tasks_own on public.tasks;
create policy tasks_own on public.tasks for all to authenticated
  using (exists (select 1 from public.boards b where b.id = tasks.board_id and b.user_id = auth.uid()))
  with check (
    exists (select 1 from public.boards b where b.id = tasks.board_id and b.user_id = auth.uid())
    and exists (select 1 from public.columns c where c.id = tasks.column_id and c.board_id = tasks.board_id)
  );

drop policy if exists categories_own on public.categories;
create policy categories_own on public.categories for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Read-only for users; written only by server code (Paddle webhook, admin).
drop policy if exists entitlements_select_own on public.entitlements;
create policy entitlements_select_own on public.entitlements for select to authenticated using (user_id = auth.uid());

-- notifications_log: server only (no policy, no grant).

-- ---------------------------------------------------------------- grants ---
revoke all on all tables in schema public from anonymous, authenticated;
grant usage on schema public to authenticated;
grant select, update                 on public.profiles     to authenticated;
grant select, insert, update, delete on public.boards       to authenticated;
grant select, insert, update, delete on public.columns      to authenticated;
grant select, insert, update, delete on public.tasks        to authenticated;
grant select, insert, update, delete on public.categories   to authenticated;
grant select                         on public.entitlements to authenticated;
-- Users may not change who owns a profile, or its email (set from Neon Auth).
revoke update on public.profiles from authenticated;
grant update (full_name, avatar_url, updated_at, email_notifications_enabled, notification_email,
              notification_frequency, slack_channel_id) on public.profiles to authenticated;

-- ------------------------------------------------------------- functions ---
-- SECURITY INVOKER so RLS applies (the Supabase versions were SECURITY
-- DEFINER, which let any user reorder any task).
create or replace function public.bulk_update_task_positions(task_updates jsonb)
returns void language plpgsql security invoker set search_path = public as $$
declare
  task_update jsonb;
begin
  for task_update in select * from jsonb_array_elements(task_updates) loop
    update public.tasks
       set position = (task_update->>'position')::integer
     where id = (task_update->>'id')::uuid;
  end loop;
end;
$$;

create or replace function public.increment_task_positions(p_column_id uuid)
returns void language plpgsql security invoker set search_path = public as $$
begin
  update public.tasks set position = position + 1
   where column_id = p_column_id and archived = false;
end;
$$;

revoke all on function public.bulk_update_task_positions(jsonb) from public;
revoke all on function public.increment_task_positions(uuid)    from public;
grant execute on function public.bulk_update_task_positions(jsonb) to authenticated;
grant execute on function public.increment_task_positions(uuid)    to authenticated;
