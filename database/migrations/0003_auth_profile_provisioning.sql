-- 0003: create a viewer profile for every new Supabase Auth user. Additive; safe to re-run.
-- Do NOT apply database/seed.sql to production: its demo profiles include an admin.

-- ---------------------------------------------------------------------------
-- Supabase Auth integration: every new auth user gets a `viewer` profile.
--
-- The role is the literal 'viewer'. No metadata column is consulted for it, so a user cannot
-- choose their own role at signup. Only an admin (Settings -> Users and roles, or
-- `make set-role`) can raise it. RLS on profiles is unchanged: authenticated users can select
-- their own row and have no insert or update policy, so they cannot change a role through the
-- Data API either. Backend provisioning (`get_or_provision`) does the same insert, so this trigger
-- only makes users visible to admins as soon as they confirm their email.
--
-- There is no foreign key from profiles.id to auth.users: the SQLite demo has no auth schema.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_auth_user() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if new.email is null then
        return new;
    end if;
    insert into public.profiles (id, email, full_name, role)
    values (
        new.id::text,
        lower(new.email),
        coalesce(
            nullif(left(new.raw_user_meta_data->>'full_name', 255), ''),
            split_part(new.email, '@', 1)
        ),
        'viewer'
    )
    on conflict do nothing;
    return new;
end;
$$;

revoke execute on function public.handle_new_auth_user() from public, anon, authenticated;

-- Plain Postgres (no Supabase auth schema) still applies this file; the trigger is skipped there.
do $$
begin
    if to_regclass('auth.users') is not null then
        drop trigger if exists on_auth_user_created_clouddesk on auth.users;
        create trigger on_auth_user_created_clouddesk
            after insert on auth.users
            for each row execute function public.handle_new_auth_user();
    end if;
end;
$$;
