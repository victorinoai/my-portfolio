-- Migration 2026-12-10: Calendar of workdays and days off for /work.
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run. Safe to run twice.
-- work_days: each person's regular workdays as ISO weekday digits (1 = Mon ... 7 = Sun); default Mon-Fri.
-- days_off: holidays (user_id null = whole team) and one person's leave, sick day or day off.
-- Only admins add or remove days off and change workdays. Employees see team holidays and their own days off.

alter table public.profiles
  add column if not exists work_days text not null default '12345' check (work_days ~ '^[1-7]{0,7}$');

create table if not exists public.days_off (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid references public.profiles(id) on delete cascade,
  day        date not null,
  kind       text not null default 'off' check (kind in ('holiday', 'leave', 'sick', 'off')),
  note       text not null default '' check (length(note) <= 200),
  created_at timestamptz not null default now()
);
create index if not exists days_off_day on public.days_off (day);

alter table public.days_off enable row level security;
revoke all on public.days_off from anon;
grant select, insert, update, delete on public.days_off to authenticated;

drop policy if exists days_off_read on public.days_off;
create policy days_off_read on public.days_off for select to authenticated
  using (public.is_admin() or (public.is_member() and (user_id is null or user_id = auth.uid())));
drop policy if exists days_off_admin_write on public.days_off;
create policy days_off_admin_write on public.days_off for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
