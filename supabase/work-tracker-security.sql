-- Migration 2026-12-13: security hardening for /work (from the security audit).
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run. Safe to run twice.
-- Needs work-tracker-admin.sql (public.is_owner()).

-- 1. Profile guard, stricter. Before: an admin could change any profile's id, email or sign-up date, and edit the owner's
--    profile. Changing ids is the first step of taking over another account, so only the SQL editor may do it now.
create or replace function public.profiles_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;  -- SQL editor / service role
  if new.id is distinct from old.id or new.email is distinct from old.email or new.created_at is distinct from old.created_at then
    raise exception 'Account id, email and sign-up date can only be changed in the Supabase SQL editor';
  end if;
  if old.is_owner and not public.is_owner() then
    raise exception 'Only the owner can edit the owner''s profile';
  end if;
  if new.is_owner is distinct from old.is_owner then
    raise exception 'The owner flag can only be changed in the Supabase SQL editor';
  end if;
  if (new.role is distinct from old.role or new.active is distinct from old.active) and not public.is_owner() then
    raise exception 'Only the owner can change access or roles';
  end if;
  if old.is_owner and (new.active = false or new.role <> 'admin') then
    raise exception 'The owner account can''t be suspended or demoted';
  end if;
  if new.active = false and old.active then new.suspended_at := now(); end if;
  if new.active then new.suspended_at := null; end if;
  if new.suspended_at is distinct from old.suspended_at and not new.active and not public.is_owner() then
    raise exception 'Only the owner can decline or suspend people';
  end if;
  return new;
end $$;
drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard before update on public.profiles
  for each row execute function public.profiles_guard();

-- 2. Size limits. Names come straight from the public sign-up form; without limits one account could store megabytes
--    and slow every page that lists people. NOT VALID = checks new writes only, existing rows are left alone.
alter table public.profiles drop constraint if exists profiles_len;
alter table public.profiles add constraint profiles_len check (
  length(coalesce(full_name, '')) <= 120 and length(coalesce(title, '')) <= 120 and length(coalesce(email, '')) <= 320
  and length(coalesce(daily_target, '')) <= 500 and length(coalesce(work_days, '')) <= 7) not valid;
alter table public.clients drop constraint if exists clients_len;
alter table public.clients add constraint clients_len check (length(name) <= 200 and length(coalesce(notes, '')) <= 4000) not valid;
alter table public.jobs drop constraint if exists jobs_len;
alter table public.jobs add constraint jobs_len check (length(title) <= 300 and length(coalesce(notes, '')) <= 4000) not valid;
alter table public.notes drop constraint if exists notes_len;
alter table public.notes add constraint notes_len check (length(coalesce(body, '')) <= 50000) not valid;

-- 3. Logged-out visitors don't need the access-check helpers (they can't read any table anyway).
revoke execute on function public.is_admin(), public.is_member(), public.is_owner() from public, anon;
grant execute on function public.is_admin(), public.is_member(), public.is_owner() to authenticated;

-- 4. Fixed search path on the notes timestamp trigger (the others already have one).
alter function public.notes_touch() set search_path = public;
