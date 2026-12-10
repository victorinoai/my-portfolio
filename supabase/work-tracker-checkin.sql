-- Migration 2026-12-10: daily check-in / check-out for the /work dashboard.
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run. Safe to run twice.
-- One row per person per day. Employees see and edit only their own row; admins see everyone.
-- Times are stamped by the database (now()), so nobody can back-date a check-in or check-out.
-- Employees may change only their planned end time; admins can correct anything.

create table if not exists public.shifts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  work_date   date not null,
  start_at    timestamptz not null default now(),
  planned_end timestamptz,
  end_at      timestamptz,
  created_at  timestamptz not null default now(),
  unique (user_id, work_date),
  check (planned_end is null or planned_end > start_at),
  check (end_at is null or end_at >= start_at)
);

create or replace function public.shifts_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  pe timestamptz := new.planned_end;
  checking_out boolean := new.end_at is not null;
begin
  if public.is_admin() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.user_id  := auth.uid();
    new.start_at := now();
    new.end_at   := null;
    if abs(new.work_date - (now() at time zone 'Asia/Manila')::date) > 1 then
      raise exception 'work_date must be today';
    end if;
  else
    new := old;
    new.planned_end := pe;
    if old.end_at is null and checking_out then
      new.end_at := now();
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists shifts_guard on public.shifts;
create trigger shifts_guard before insert or update on public.shifts
  for each row execute function public.shifts_guard();

alter table public.shifts enable row level security;
revoke all on public.shifts from anon;
grant select, insert, update, delete on public.shifts to authenticated;

drop policy if exists shifts_read on public.shifts;
create policy shifts_read on public.shifts for select to authenticated
  using (public.is_admin() or (public.is_member() and user_id = auth.uid()));
drop policy if exists shifts_insert on public.shifts;
create policy shifts_insert on public.shifts for insert to authenticated
  with check (public.is_admin() or (public.is_member() and user_id = auth.uid()));
drop policy if exists shifts_update on public.shifts;
create policy shifts_update on public.shifts for update to authenticated
  using (public.is_admin() or (public.is_member() and user_id = auth.uid()))
  with check (public.is_admin() or (public.is_member() and user_id = auth.uid()));
drop policy if exists shifts_delete on public.shifts;
create policy shifts_delete on public.shifts for delete to authenticated
  using (public.is_admin());
