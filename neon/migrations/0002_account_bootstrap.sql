-- ===========================================================================
-- Account bootstrap: called by the server (POST /api/account/bootstrap) right
-- after sign-in, as the database owner. Not exposed to the Data API.
--
-- Identity (email, verified flag, name, image) is read from neon_auth."user"
-- itself, never from the caller, so it cannot be spoofed.
--
-- 1. Legacy claim: data migrated from Supabase keeps the old Supabase user id.
--    When a Neon Auth user with a VERIFIED email matches a migrated profile,
--    that profile (and, via ON UPDATE CASCADE, its boards, categories,
--    entitlements, notifications) moves to the Neon user id. An unverified
--    match returns 'verify_required' so the app can ask for an email code —
--    otherwise anyone could register someone else's address and take their
--    boards.
-- 2. Otherwise ensures a profile row exists for the user.
--
-- Returns: 'existing' | 'claimed' | 'created' | 'verify_required' | 'no_user'
-- ===========================================================================

drop function if exists public.bootstrap_account(uuid, text, boolean, text, text);

create or replace function public.bootstrap_account(p_user_id uuid)
returns text
language plpgsql security invoker set search_path = public as $$
declare
  u neon_auth."user"%rowtype;
  legacy_id uuid;
begin
  if exists (select 1 from public.profiles where id = p_user_id) then
    return 'existing';
  end if;

  select * into u from neon_auth."user" where id = p_user_id;
  if not found then
    return 'no_user';
  end if;

  select p.id into legacy_id
    from public.profiles p
   where lower(p.email) = lower(u.email)
     and not exists (select 1 from neon_auth."user" nu where nu.id = p.id)
   order by p.created_at
   limit 1
   for update;

  if legacy_id is not null then
    if not coalesce(u."emailVerified", false) then
      return 'verify_required';
    end if;
    update public.profiles
       set id = p_user_id,
           full_name = coalesce(full_name, u.name),
           avatar_url = coalesce(avatar_url, u.image),
           updated_at = now()
     where id = legacy_id;
    return 'claimed';
  end if;

  insert into public.profiles (id, email, full_name, avatar_url)
  values (p_user_id, u.email, nullif(u.name, ''), u.image)
  on conflict (id) do nothing;
  return 'created';
end;
$$;

revoke all on function public.bootstrap_account(uuid) from public, anonymous, authenticated;
