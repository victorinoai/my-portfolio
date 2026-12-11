-- Migration 2026-12-12: owner-only admin console for /work.
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run. Safe to run twice.
-- 1. profiles.is_owner marks the one owner account (the first admin). Only the owner sees the console,
--    approves, suspends, changes roles or turns access on/off. Nobody can make themselves owner.
-- 2. profiles.last_seen_at (online now) and suspended_at (suspended vs. waiting for approval).
-- 3. activity_log: who did what, written by triggers; only the owner can read it.
-- 4. owner_sign_ins(): last sign-in time per person, owner only.

alter table public.profiles add column if not exists is_owner boolean not null default false;
alter table public.profiles add column if not exists last_seen_at timestamptz;
alter table public.profiles add column if not exists suspended_at timestamptz;

-- The owner is the earliest active admin; set once, only when no owner exists yet.
update public.profiles set is_owner = true
where id = (select id from public.profiles where role = 'admin' and active order by created_at limit 1)
  and not exists (select 1 from public.profiles where is_owner);
create unique index if not exists profiles_one_owner on public.profiles (is_owner) where is_owner;

create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and active and is_owner);
$$;
grant execute on function public.is_owner() to authenticated;

-- Guard: only the owner changes role, access or owner flag; the owner can't lock themselves out.
create or replace function public.profiles_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;  -- SQL editor / service role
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

-- Heartbeat: each signed-in person marks themselves as seen (employees can't update profiles directly).
create or replace function public.touch_seen() returns void
language sql security definer set search_path = public as $$
  update public.profiles set last_seen_at = now() where id = auth.uid();
$$;
revoke all on function public.touch_seen() from public, anon;
grant execute on function public.touch_seen() to authenticated;

-- Last sign-in per person (from auth.users), owner only.
create or replace function public.owner_sign_ins() returns table (id uuid, last_sign_in_at timestamptz)
language sql stable security definer set search_path = public, auth as $$
  select u.id, u.last_sign_in_at from auth.users u where public.is_owner();
$$;
revoke all on function public.owner_sign_ins() from public, anon;
grant execute on function public.owner_sign_ins() to authenticated;

-- Activity log
create table if not exists public.activity_log (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  actor_id   uuid,
  actor      text not null default '',
  action     text not null,
  target     text not null default ''
);
create index if not exists activity_log_at on public.activity_log (at desc);
alter table public.activity_log enable row level security;
revoke all on public.activity_log from anon, authenticated;
grant select on public.activity_log to authenticated;
drop policy if exists activity_owner_read on public.activity_log;
create policy activity_owner_read on public.activity_log for select to authenticated using (public.is_owner());

create or replace function public.log_activity(p_action text, p_target text) returns void
language sql security definer set search_path = public as $$
  insert into public.activity_log (actor_id, actor, action, target)
  values (auth.uid(),
          coalesce((select nullif(full_name, '') from public.profiles where id = auth.uid()),
                   (select email from public.profiles where id = auth.uid()), 'System'),
          p_action, coalesce(p_target, ''));
$$;
revoke all on function public.log_activity(text, text) from public, anon, authenticated;

create or replace function public.log_profiles() returns trigger
language plpgsql security definer set search_path = public as $$
declare who text := coalesce(nullif(coalesce(new.full_name, old.full_name), ''), coalesce(new.email, old.email));
begin
  if tg_op = 'INSERT' then perform public.log_activity('signed up', who); return new; end if;
  if new.active and not old.active then
    perform public.log_activity(case when old.suspended_at is null then 'approved' else 'reactivated' end, who);
  elsif old.active and not new.active then perform public.log_activity('suspended', who);
  elsif not new.active and not old.active and old.suspended_at is null and new.suspended_at is not null then perform public.log_activity('declined', who);
  end if;
  if new.role is distinct from old.role then perform public.log_activity('made ' || new.role, who); end if;
  return new;
end $$;
drop trigger if exists log_profiles on public.profiles;
create trigger log_profiles after insert or update of active, role, suspended_at on public.profiles
  for each row execute function public.log_profiles();

create or replace function public.log_jobs() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then perform public.log_activity('added task', new.title);
  elsif tg_op = 'DELETE' then perform public.log_activity('deleted task', old.title); return old;
  else
    if new.status is distinct from old.status then perform public.log_activity('task ' || replace(new.status, '_', ' '), new.title); end if;
    if new.assignee_id is distinct from old.assignee_id then
      perform public.log_activity('reassigned task', new.title || ' → ' ||
        coalesce((select coalesce(nullif(full_name, ''), email) from public.profiles where id = new.assignee_id), 'nobody'));
    end if;
  end if;
  return new;
end $$;
drop trigger if exists log_jobs on public.jobs;
create trigger log_jobs after insert or delete or update of status, assignee_id on public.jobs
  for each row execute function public.log_jobs();

create or replace function public.log_shifts() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then perform public.log_activity('checked in', to_char(new.start_at at time zone 'Asia/Manila', 'HH12:MI AM'));
  elsif new.end_at is not null and old.end_at is null then perform public.log_activity('checked out', to_char(new.end_at at time zone 'Asia/Manila', 'HH12:MI AM'));
  end if;
  return new;
end $$;
drop trigger if exists log_shifts on public.shifts;
create trigger log_shifts after insert or update of end_at on public.shifts
  for each row execute function public.log_shifts();

create or replace function public.log_days_off() returns trigger
language plpgsql security definer set search_path = public as $$
declare r public.days_off := case when tg_op = 'DELETE' then old else new end;
begin
  perform public.log_activity(case when tg_op = 'DELETE' then 'removed day off' else 'added day off' end,
    coalesce((select coalesce(nullif(full_name, ''), email) from public.profiles where id = r.user_id), 'Whole team')
    || ' · ' || to_char(r.day, 'Mon DD'));
  return r;
end $$;
drop trigger if exists log_days_off on public.days_off;
create trigger log_days_off after insert or delete on public.days_off
  for each row execute function public.log_days_off();
