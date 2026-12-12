-- Migration 2026-12-13: salary per person per client on /work (PHP).
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run. Safe to run twice.
-- Only the owner (Reb) can set it. Each team member can see only their own amounts; other admins see only their own too.
-- Needs work-tracker-admin.sql (public.is_owner()).

create table if not exists public.client_pay (
  client_id  uuid not null references public.clients(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  amount     numeric(14,2) not null check (amount >= 0 and amount < 1000000000000),
  updated_at timestamptz not null default now(),
  primary key (client_id, user_id)
);
create index if not exists client_pay_user on public.client_pay (user_id);

alter table public.client_pay enable row level security;
revoke all on public.client_pay from anon;
grant select, insert, update, delete on public.client_pay to authenticated;

drop policy if exists client_pay_read on public.client_pay;
create policy client_pay_read on public.client_pay for select to authenticated
  using (public.is_owner() or (public.is_member() and user_id = auth.uid()));
drop policy if exists client_pay_owner_insert on public.client_pay;
create policy client_pay_owner_insert on public.client_pay for insert to authenticated
  with check (public.is_owner());
drop policy if exists client_pay_owner_update on public.client_pay;
create policy client_pay_owner_update on public.client_pay for update to authenticated
  using (public.is_owner()) with check (public.is_owner());
drop policy if exists client_pay_owner_delete on public.client_pay;
create policy client_pay_owner_delete on public.client_pay for delete to authenticated
  using (public.is_owner());
