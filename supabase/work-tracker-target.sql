-- Migration 2026-12-10: daily work target per person, shown on their /work dashboard.
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run. Safe to run twice.
-- Only admins can set it (profiles_admin_update); each person reads their own (profiles_read).
alter table public.profiles
  add column if not exists daily_target text not null default '' check (length(daily_target) <= 500);
