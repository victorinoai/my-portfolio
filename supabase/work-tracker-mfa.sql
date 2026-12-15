-- Migration 2026-12-16: two-step login (authenticator app) enforced by the database.
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run. Safe to run twice.
-- Needs work-tracker.sql and work-tracker-admin.sql (is_member, is_admin, is_owner).
--
-- Once someone turns on two-step login, their password alone opens nothing: every access check below also needs
-- the session that entered the 6-digit code (aal2). People without two-step login work exactly as before.
--
-- Lost phone? Remove that person's code in the SQL editor, then they sign in with the password and set it up again:
--   delete from auth.mfa_factors where user_id = (select id from auth.users where email = 'their@email');

create or replace function public.mfa_ok() returns boolean
language sql stable security definer set search_path = public, auth as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified');
$$;
revoke all on function public.mfa_ok() from public, anon;
grant execute on function public.mfa_ok() to authenticated;

create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and active) and public.mfa_ok();
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and active and role = 'admin') and public.mfa_ok();
$$;

create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and active and is_owner) and public.mfa_ok();
$$;

revoke execute on function public.is_admin(), public.is_member(), public.is_owner() from public, anon;
grant execute on function public.is_admin(), public.is_member(), public.is_owner() to authenticated;
