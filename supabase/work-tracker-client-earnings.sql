-- Migration 2026-12-12: earnings per client on /work (PHP), owner only (Reb). Needs work-tracker-admin.sql (public.is_owner()).
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run. Safe to run twice.
-- Kept in its own table because team members can read public.clients; only the owner can see or change earnings, other admins included.

create table if not exists public.client_earnings (
  client_id  uuid primary key references public.clients(id) on delete cascade,
  amount     numeric(14,2) not null default 0 check (amount >= 0 and amount < 1000000000000),
  updated_at timestamptz not null default now()
);

alter table public.client_earnings enable row level security;
revoke all on public.client_earnings from anon;
grant select, insert, update, delete on public.client_earnings to authenticated;

drop policy if exists client_earnings_admin on public.client_earnings;
drop policy if exists client_earnings_owner on public.client_earnings;
create policy client_earnings_owner on public.client_earnings for all to authenticated
  using (public.is_owner()) with check (public.is_owner());
