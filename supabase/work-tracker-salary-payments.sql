-- Migration 2026-12-13: "Received" on /work Clients = money a team member received as salary for a client (PHP).
-- Each payment: person, client, amount, date. How often = how that person is paid for that client.
-- A person's salary for a month shows Paid once what they received that month covers their monthly salary.
-- Only the owner (Reb) records payments; each person sees only their own; other admins only their own too.
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run. Safe to run twice.
-- Needs work-tracker-admin.sql (public.is_owner()) and work-tracker-client-pay.sql.

create table if not exists public.salary_payments (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references public.clients(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  amount      numeric(14,2) not null check (amount > 0 and amount < 1000000000000),
  received_on date not null,
  created_at  timestamptz not null default now()
);
create index if not exists salary_payments_user on public.salary_payments (user_id, received_on);
create index if not exists salary_payments_client on public.salary_payments (client_id, received_on);

alter table public.salary_payments enable row level security;
revoke all on public.salary_payments from anon;
grant select, insert, update, delete on public.salary_payments to authenticated;

drop policy if exists salary_payments_read on public.salary_payments;
create policy salary_payments_read on public.salary_payments for select to authenticated
  using (public.is_owner() or (public.is_member() and user_id = auth.uid()));
drop policy if exists salary_payments_owner_insert on public.salary_payments;
create policy salary_payments_owner_insert on public.salary_payments for insert to authenticated
  with check (public.is_owner());
drop policy if exists salary_payments_owner_update on public.salary_payments;
create policy salary_payments_owner_update on public.salary_payments for update to authenticated
  using (public.is_owner()) with check (public.is_owner());
drop policy if exists salary_payments_owner_delete on public.salary_payments;
create policy salary_payments_owner_delete on public.salary_payments for delete to authenticated
  using (public.is_owner());

-- How often each person is paid for a client (same rules as their monthly salary: owner writes, each person reads their own).
alter table public.client_pay add column if not exists schedule text;
alter table public.client_pay drop constraint if exists client_pay_schedule_check;
alter table public.client_pay add constraint client_pay_schedule_check
  check (schedule is null or schedule in ('weekly', 'monthly', 'once'));
