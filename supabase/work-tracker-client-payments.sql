-- Migration 2026-12-13: payment history per client, and salary paid/not paid per person per client per month (PHP).
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run. Safe to run twice.
-- Needs work-tracker-admin.sql (public.is_owner()), work-tracker-client-earnings.sql and work-tracker-client-pay.sql.

-- 1. Every payment a client makes (owner only).
create table if not exists public.client_payments (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references public.clients(id) on delete cascade,
  amount      numeric(14,2) not null check (amount > 0 and amount < 1000000000000),
  received_on date not null,
  created_at  timestamptz not null default now()
);
create index if not exists client_payments_client on public.client_payments (client_id, received_on);

alter table public.client_payments enable row level security;
revoke all on public.client_payments from anon;
grant select, insert, update, delete on public.client_payments to authenticated;
drop policy if exists client_payments_owner on public.client_payments;
create policy client_payments_owner on public.client_payments for all to authenticated
  using (public.is_owner()) with check (public.is_owner());

-- Move the single Received amount each client had into the history, once (only clients with no payments yet).
insert into public.client_payments (client_id, amount, received_on)
select e.client_id, e.amount, coalesce(e.received_on, e.updated_at::date)
from public.client_earnings e
where e.amount > 0
  and not exists (select 1 from public.client_payments p where p.client_id = e.client_id);

-- 2. Salary paid for a month (month = first day of that month). The owner ticks it; each person sees only their own.
create table if not exists public.salary_paid (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  client_id  uuid not null references public.clients(id) on delete cascade,
  month      date not null check (extract(day from month) = 1),
  paid_on    date not null default current_date,
  primary key (user_id, client_id, month)
);

alter table public.salary_paid enable row level security;
revoke all on public.salary_paid from anon;
grant select, insert, update, delete on public.salary_paid to authenticated;
drop policy if exists salary_paid_read on public.salary_paid;
create policy salary_paid_read on public.salary_paid for select to authenticated
  using (public.is_owner() or (public.is_member() and user_id = auth.uid()));
drop policy if exists salary_paid_owner_insert on public.salary_paid;
create policy salary_paid_owner_insert on public.salary_paid for insert to authenticated
  with check (public.is_owner());
drop policy if exists salary_paid_owner_update on public.salary_paid;
create policy salary_paid_owner_update on public.salary_paid for update to authenticated
  using (public.is_owner()) with check (public.is_owner());
drop policy if exists salary_paid_owner_delete on public.salary_paid;
create policy salary_paid_owner_delete on public.salary_paid for delete to authenticated
  using (public.is_owner());
